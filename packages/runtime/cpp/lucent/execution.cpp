#include "execution.h"

#if defined(__APPLE__)
#include <dispatch/dispatch.h>
#endif

#include <pthread.h>

#if defined(__APPLE__)
#include <dlfcn.h>
#endif

#include <cmath>
#include <map>
#include <mutex>
#include <stdexcept>
#include <system_error>

// An actor is entered by its lock (LucentScope) rather than by the
// thread-local below, so current() asks it first.
#include "scheduler.h"
#include "trace.h"

namespace lucent {

namespace {

// Constant-initialized: safe to use during static initialization.
std::atomic<ContextId> nextContextId{1};

// The context this thread entered, other than an actor.
thread_local ExecutionContext* entered = nullptr;

// The JavaScript runtime this thread runs for (RuntimeEntry), or 0.
thread_local RuntimeId runningFor = 0;

/// Runs the main context's timers: the platform's main loop has none that
/// every platform shares, and they must not wait behind module code.
WorkerThread& clock() {
  static auto* thread = new std::shared_ptr<WorkerThread>(WorkerThread::start([](Job& job) { detail::runGuarded(job, "job"); }));
  return **thread;
}

class MainContext final : public ExecutionContext {
 public:
  MainContext() = default;

 private:
  bool dispatch(Job job) override {
    postToMain([this, job = std::move(job)]() mutable { runTurn(job); });
    return true;
  }

  bool dispatchDelayed(double ms, Job job) override {
    return clock().postDelayed(ms, [this, job = std::move(job)]() mutable { post(std::move(job)); });
  }

  bool onExecutor() const override { return onMainThread(); }
};

}  // namespace

#if defined(__APPLE__)
namespace {

/// libobjc's pool functions, found once: every Apple process has libobjc
/// loaded, but a host binary (tests, tools) need not link it.
struct PoolFunctions {
  void* (*push)() = nullptr;
  void (*pop)(void*) = nullptr;

  PoolFunctions()
      : push(reinterpret_cast<void* (*)()>(dlsym(RTLD_DEFAULT, "objc_autoreleasePoolPush"))),
        pop(reinterpret_cast<void (*)(void*)>(dlsym(RTLD_DEFAULT, "objc_autoreleasePoolPop"))) {}
};

const PoolFunctions& poolFunctions() {
  static const PoolFunctions functions;
  return functions;
}

}  // namespace

detail::AutoreleasePool::AutoreleasePool() {
  const PoolFunctions& f = poolFunctions();
  if (f.push && f.pop) pool_ = f.push();
}

detail::AutoreleasePool::~AutoreleasePool() {
  if (pool_) poolFunctions().pop(pool_);
}
#endif

void detail::runGuarded(Job& job, const char* where) {
  try {
    job();
  } catch (...) {
    reportUncaught(std::current_exception(), where);
  }
}

void detail::runOn(ExecutionContext* on, Job job) {
  if (on && !on->onExecutor()) {
    // Kept here as well: a context that refuses the job destroys it.
    auto kept = std::make_shared<Job>(std::move(job));
    if (on->post([kept] { (*kept)(); })) return;

    job = std::move(*kept);
  }

  job();
}

// --- WorkerThread ---------------------------------------------------------------

std::shared_ptr<WorkerThread> WorkerThread::start(Run run) {
  std::shared_ptr<WorkerThread> worker(new WorkerThread(std::move(run)));

  // pthreads, for the stack size std::thread cannot set. The thread owns a
  // reference until it ends.
  auto* owned = new std::shared_ptr<WorkerThread>(worker);
  auto body = [](void* p) -> void* {
    std::unique_ptr<std::shared_ptr<WorkerThread>> self(static_cast<std::shared_ptr<WorkerThread>*>(p));
    (*self)->loop();
    return nullptr;
  };

  pthread_attr_t attr;
  pthread_attr_init(&attr);
  pthread_attr_setstacksize(&attr, kThreadStackSize);
  pthread_attr_setdetachstate(&attr, PTHREAD_CREATE_DETACHED);

  // Known before the thread runs any job: isCurrent() reads it unlocked.
  std::unique_lock<std::mutex> g(worker->m_);
  pthread_t thread;
  int failed = pthread_create(&thread, &attr, body, owned);
  pthread_attr_destroy(&attr);

  if (failed) {
    delete owned;
    throw std::system_error(failed, std::generic_category(), "Lucent could not start a thread");
  }

  worker->idCv_.wait(g, [&] { return worker->started_; });
  return worker;
}

bool WorkerThread::post(Job job) {
  {
    std::lock_guard<std::mutex> g(m_);

    if (stopping_) return false;

    jobs_.push_back(std::move(job));
  }

  cv_.notify_one();
  return true;
}

bool WorkerThread::postDelayed(double ms, Job job) {
  if (!(ms > 0)) ms = 0;
  auto at = std::chrono::steady_clock::now() + std::chrono::microseconds(static_cast<int64_t>(ms * 1000));

  {
    std::lock_guard<std::mutex> g(m_);

    if (stopping_) return false;

    timers_.push(Timer{at, timerSeq_++, std::move(job)});
  }

  cv_.notify_one();
  return true;
}

size_t WorkerThread::pendingWork() {
  std::lock_guard<std::mutex> g(m_);
  return jobs_.size() + timers_.size() + running_;
}

bool WorkerThread::waitIdle(double timeoutMs) {
  std::unique_lock<std::mutex> g(m_);
  return idleCv_.wait_for(g, std::chrono::microseconds(static_cast<int64_t>(timeoutMs * 1000)),
                          [this] { return stopped_ || (jobs_.empty() && timers_.empty() && running_ == 0); });
}

void WorkerThread::stop(Job last) {
  {
    std::lock_guard<std::mutex> g(m_);

    if (stopping_) return;

    stopping_ = true;
    last_ = std::move(last);
  }

  cv_.notify_all();
}

bool WorkerThread::waitStopped(double timeoutMs) {
  std::unique_lock<std::mutex> g(m_);
  return idleCv_.wait_for(g, std::chrono::microseconds(static_cast<int64_t>(timeoutMs * 1000)), [this] { return stopped_; });
}

void WorkerThread::loop() {
  std::unique_lock<std::mutex> g(m_);
  id_ = std::this_thread::get_id();
  started_ = true;
  idCv_.notify_all();

  while (!stopping_) {
    auto now = std::chrono::steady_clock::now();
    while (!timers_.empty() && timers_.top().at <= now) {
      jobs_.push_back(std::move(const_cast<Timer&>(timers_.top()).job));
      timers_.pop();
    }

    if (!jobs_.empty()) {
      Job job = std::move(jobs_.front());
      jobs_.pop_front();
      running_++;
      g.unlock();

      {
        detail::AutoreleasePool pool;

        run_(job);
        // Unlocked: what the job captured may post again.
        job = nullptr;
      }

      g.lock();
      running_--;
      if (jobs_.empty() && timers_.empty() && running_ == 0) idleCv_.notify_all();
      continue;
    }

    if (timers_.empty()) {
      cv_.wait(g);
    } else {
      // A copy: wait_until reads the deadline after unlocking, when a
      // postDelayed may have reallocated the heap.
      const auto deadline = timers_.top().at;
      cv_.wait_until(g, deadline);
    }
  }

  Job last = std::move(last_);
  std::deque<Job> dropped;
  dropped.swap(jobs_);
  auto timers = std::move(timers_);
  g.unlock();

  {
    detail::AutoreleasePool pool;

    if (last) detail::runGuarded(last, "job");

    // Released here, on this thread, like the jobs that ran.
    last = nullptr;
    dropped.clear();
    timers = {};
  }

  g.lock();
  stopped_ = true;
  g.unlock();
  idleCv_.notify_all();
}

// --- ExecutionContext -----------------------------------------------------------

ExecutionContext::ExecutionContext() : id_(nextContextId.fetch_add(1, std::memory_order_relaxed)) {}

ExecutionContext* ExecutionContext::current() {
  if (Actor* actor = Actor::current()) return actor;

  return entered;
}

ContextRef ExecutionContext::currentRef() {
  ExecutionContext* context = current();
  return context ? context->shared_from_this() : nullptr;
}

ExecutionContext& ExecutionContext::of(const ContextRef& ref) { return ref ? *ref : Actor::shared(); }

// --- JavaScript runtimes ---------------------------------------------------------

namespace {

struct Runtimes {
  std::mutex m;
  /// In the order they were attached: the last still there is the default.
  std::vector<std::pair<RuntimeId, std::weak_ptr<RuntimeWork>>> attached;
};

/// Never destroyed: a scope released during static destruction could need
/// contexts already gone.
Runtimes& runtimes() {
  static auto* state = new Runtimes();
  return *state;
}

/// The default runtime: the last attached JavaScript runtime that is
/// live, else the last attached that is still there; never a native call.
/// Under the lock.
RuntimeId defaultRuntime(Runtimes& r) {
  RuntimeId fallback = 0;

  for (auto it = r.attached.rbegin(); it != r.attached.rend(); ++it) {
    auto work = it->second.lock();
    if (!work || !work->javascript()) continue;
    if (work->live()) return it->first;
    if (!fallback) fallback = it->first;
  }

  return fallback;
}

/// A scope disposed once made: the module scope of a runtime that is gone.
const std::shared_ptr<Scope>& goneScope() {
  static auto* scope = [] {
    auto* s = new std::shared_ptr<Scope>(Scope::create(0));
    (*s)->dispose();
    return s;
  }();
  return *scope;
}

}  // namespace

RuntimeId newRuntimeId() {
  static std::atomic<RuntimeId> next{1};
  return next.fetch_add(1, std::memory_order_relaxed);
}

void attachRuntime(RuntimeId id, std::weak_ptr<RuntimeWork> work) {
  Runtimes& r = runtimes();
  std::lock_guard<std::mutex> g(r.m);

  std::erase_if(r.attached, [](const auto& entry) { return entry.second.expired(); });
  r.attached.emplace_back(id, std::move(work));
}

void detachRuntime(RuntimeId id) {
  Runtimes& r = runtimes();
  std::lock_guard<std::mutex> g(r.m);

  std::erase_if(r.attached, [id](const auto& entry) { return entry.first == id || entry.second.expired(); });
}

RuntimeId currentRuntime() {
  if (runningFor) return runningFor;

  Runtimes& r = runtimes();
  std::lock_guard<std::mutex> g(r.m);
  return defaultRuntime(r);
}

size_t otherRuntimes(RuntimeId except) {
  Runtimes& r = runtimes();
  std::lock_guard<std::mutex> g(r.m);

  size_t n = 0;
  for (auto& [id, weak] : r.attached) {
    if (id == except) continue;
    if (auto work = weak.lock(); work && work->live() && work->javascript()) n++;
  }
  return n;
}

RuntimeEntry::RuntimeEntry(RuntimeId id) : previous_(runningFor) { runningFor = id; }

RuntimeEntry::~RuntimeEntry() { runningFor = previous_; }

std::shared_ptr<Scope> moduleScope() {
  ExecutionContext* context = ExecutionContext::current();
  return moduleScope(context && context->isActor() ? *context : Actor::shared());
}

std::shared_ptr<Scope> moduleScope(ExecutionContext& actor) {
  std::shared_ptr<RuntimeWork> work;

  {
    Runtimes& r = runtimes();
    std::lock_guard<std::mutex> g(r.m);

    RuntimeId id = runningFor ? runningFor : defaultRuntime(r);
    if (!id) return actor.root();

    for (auto& [attached, w] : r.attached) {
      if (attached != id) continue;

      work = w.lock();
      break;
    }
  }

  // Outside the lock: making the scope may take the host's.
  if (work) {
    if (auto scope = work->scopeFor(actor)) return scope;
  }

  // The runtime the thread runs for is gone (or never attached): nothing
  // more starts for it.
  return goneScope();
}

namespace {

struct ViewRequest {
  std::weak_ptr<Scope> host;
  Scope::CleanupId cleanup = 0;
  std::shared_ptr<Scope> work;
};

struct ViewRequests {
  std::mutex mutex;
  std::map<double, ViewRequest> pending;
};

ViewRequests& viewRequests() {
  static auto* requests = new ViewRequests;
  return *requests;
}

thread_local std::shared_ptr<Scope> viewWork;

}  // namespace

ViewWork::ViewWork(std::shared_ptr<Scope> scope) : previous_(std::exchange(viewWork, std::move(scope))) {}
ViewWork::~ViewWork() { viewWork = std::move(previous_); }

void reserveViewRequest(double id, const std::shared_ptr<Scope>& host) {
  auto& r = viewRequests();
  {
    std::lock_guard lock(r.mutex);
    if (!r.pending.try_emplace(id, ViewRequest{host, 0, {}}).second)
      throw std::invalid_argument("duplicate view request");
  }
  // Registration can immediately invoke the callback on a disposed host.
  auto cleanup = host->onDispose([id] { endViewRequest(id); });
  {
    std::lock_guard lock(r.mutex);
    if (auto it = r.pending.find(id); it != r.pending.end()) {
      it->second.cleanup = cleanup;
      return;
    }
  }
  host->remove(cleanup);
}

void endViewRequest(double id) {
  auto& r = viewRequests();
  ViewRequest request;
  {
    std::lock_guard lock(r.mutex);
    auto entry = r.pending.extract(id);
    if (!entry) return;
    request = std::move(entry.mapped());
  }
  if (auto host = request.host.lock()) host->remove(request.cleanup);
  if (request.work) {
    if (auto error = request.work->dispose()) reportUncaught(error, "view request");
  }
}

std::shared_ptr<Scope> beginViewRequest(double id, const std::shared_ptr<Scope>& mount) {
  if (std::fmod(id, 4294967296.0) < 2147483648.0) return mount;
  if (!std::isfinite(id)) return {};
  auto& r = viewRequests();
  std::lock_guard lock(r.mutex);
  auto it = r.pending.find(id);
  if (it == r.pending.end() || it->second.work) return {};  // Already aborted or dispatched.
  return it->second.work = Scope::create(mount->runtime(), mount);
}

std::shared_ptr<Scope> ownedScope(const ContextRef& owner) {
  ExecutionContext& context = ExecutionContext::of(owner);
  if (viewWork && &context == &ExecutionContext::main()) return viewWork;
  return context.isActor() ? moduleScope(context) : context.root();
}

ExecutionContext& ExecutionContext::main() {
  // Leaked, like the main loop it stands for.
  static auto* context = [] {
    auto* kept = new std::shared_ptr<MainContext>(std::make_shared<MainContext>());
    (*kept)->makeRoot();
    return kept;
  }();
  return **context;
}

namespace {

/// `job`, recording how long it waits for its owner (named `name`, if it
/// has one) and how long it runs, under one correlation id: the one a
/// Correlate carried from the caller (a JS call), or a new one. The job
/// running where it was posted is its parent.
Job traced(Job job, const char* name) {
  uint64_t id = trace::takeCorrelation();
  if (!id) id = trace::newId();

  uint64_t parent = trace::currentId();
  trace::Mark wait = trace::begin(trace::Category::Queue, "wait");

  return [job = std::move(job), id, parent, wait, name]() mutable {
    trace::end(wait, trace::Category::Queue, "wait", {.id = id, .parent = parent, .detail = name});

    struct Running {
      trace::Mark mark = trace::begin(trace::Category::Run, "run");
      trace::Current current;
      uint64_t id;
      uint64_t parent;
      const char* name;

      Running(uint64_t id, uint64_t parent, const char* name) : current(id), id(id), parent(parent), name(name) {}

      ~Running() { trace::end(mark, trace::Category::Run, "run", {.id = id, .parent = parent, .detail = name}); }
    } running(id, parent, name);

    job();
  };
}

}  // namespace

namespace {

/// `job`, run for the runtime the poster runs for (RuntimeEntry).
Job forRuntime(Job job) {
  RuntimeId id = runningFor;
  if (!id) return job;

  return [id, job = std::move(job)]() mutable {
    RuntimeEntry entry(id);
    job();
  };
}

}  // namespace

bool ExecutionContext::post(Job job) {
  if (trace::enabled()) [[unlikely]]
    job = traced(std::move(job), traceName());

  return dispatch(forRuntime(std::move(job)));
}

bool ExecutionContext::post(Job job, const std::shared_ptr<Scope>& owner) {
  if (!owner) return post(std::move(job));

  if (owner->state() != Scope::State::Active) return false;

  std::weak_ptr<Scope> weak = owner;
  Generation generation = owner->generation();

  return post([weak, generation, job = std::move(job)]() mutable {
    auto scope = weak.lock();
    if (!scope || scope->state() != Scope::State::Active || scope->generation() != generation) return;

    job();
  });
}

bool ExecutionContext::postDelayed(double ms, Job job) { return dispatchDelayed(ms, forRuntime(std::move(job))); }

void ExecutionContext::enqueueMicrotask(Job job) {
  if (!isCurrent()) throw std::logic_error("A microtask is queued on its own context; post to another one");

  microtasks_.push_back(forRuntime(std::move(job)));
  ++*pendingMicrotasks_;
}

void ExecutionContext::drainMicrotasks() {
  if (!isCurrent()) throw std::logic_error("A context's microtasks run on that context");

  while (!microtasks_.empty()) {
    Job job = std::move(microtasks_.front());
    microtasks_.pop_front();
    --*pendingMicrotasks_;

    detail::runGuarded(job, "job");
  }
}

void ExecutionContext::runTurn(Job& job) {
  ContextEntry entry(*this);
  Job local = std::move(job);

  detail::runGuarded(local, "job");
}

// --- ContextEntry ---------------------------------------------------------------

ContextEntry::ContextEntry(ExecutionContext& context) : context_(context), previous_(entered) {
  if (context.isActor()) throw std::logic_error("An actor is entered with LucentScope");

  if (Actor::current()) {
    throw std::logic_error("Code holding an actor's lock cannot enter another context; post to it");
  }

  if (previous_ && previous_ != &context) throw std::logic_error("A context cannot enter another one; post to it");

  if (!context.onExecutor()) throw std::logic_error("A context is entered only on its own thread; post to it");

  entered = &context;
}

ContextEntry::~ContextEntry() {
  // The outermost entry: the stack is empty once it leaves.
  if (previous_ != &context_) context_.drainMicrotasks();

  entered = previous_;
}

// --- IsolatedContext ------------------------------------------------------------

IsolatedContext::IsolatedContext() = default;

std::shared_ptr<IsolatedContext> IsolatedContext::create() {
  std::shared_ptr<IsolatedContext> context(new IsolatedContext());
  std::weak_ptr<IsolatedContext> weak = context;

  context->makeRoot();

  // A job whose context is gone is dropped, destroyed on the thread.
  context->worker_ = WorkerThread::start([weak](Job& job) {
    if (auto self = weak.lock()) self->runTurn(job);
  });

  return context;
}

IsolatedContext::~IsolatedContext() { shutdown(); }

void IsolatedContext::shutdown() {
  if (stopping_.exchange(true)) return;

  // Expired when called from the destructor: the root is then disposed
  // outside a turn.
  std::weak_ptr<ExecutionContext> weak = weak_from_this();

  worker_->stop([weak, root = root()] {
    Job dispose = [root] {
      if (auto e = root->dispose()) reportUncaught(e, "scope");
    };

    if (auto self = weak.lock()) {
      static_cast<IsolatedContext&>(*self).runTurn(dispose);
    } else {
      dispose();
    }
  });
}

bool IsolatedContext::dispatch(Job job) {
  if (stopping_.load()) return false;

  return worker_->post(std::move(job));
}

bool IsolatedContext::dispatchDelayed(double ms, Job job) {
  if (stopping_.load()) return false;

  return worker_->postDelayed(ms, std::move(job));
}


// --- executors ------------------------------------------------------------

struct ExecutorContext::Lane {
  virtual ~Lane() = default;

  /// Runs `job` as it is, in order. False once stopping.
  virtual bool post(Job job) = 0;
  virtual bool postDelayed(double ms, Job job) = 0;
  virtual bool isCurrent() const = 0;
  /// Takes no more work, drops what is queued and runs `last` after the
  /// job running now. Returns at once.
  virtual void stop(Job last) = 0;
  virtual bool waitIdle(double timeoutMs) = 0;
  virtual bool waitStopped(double timeoutMs) = 0;
  virtual void* queue() const { return nullptr; }
};

namespace {

/// A thread of Lucent's own (hosts, Android).
class WorkerLane final : public ExecutorContext::Lane {
 public:
  WorkerLane() : worker_(WorkerThread::start([](Job& job) { job(); })) {}

  bool post(Job job) override { return worker_->post(std::move(job)); }
  bool postDelayed(double ms, Job job) override { return worker_->postDelayed(ms, std::move(job)); }
  bool isCurrent() const override { return worker_->isCurrent(); }
  void stop(Job last) override { worker_->stop(std::move(last)); }
  bool waitIdle(double timeoutMs) override { return worker_->waitIdle(timeoutMs); }
  bool waitStopped(double timeoutMs) override { return worker_->waitStopped(timeoutMs); }

 private:
  std::shared_ptr<WorkerThread> worker_;
};

#if defined(__APPLE__)

/// A serial dispatch queue (Apple platforms): what platform APIs take as
/// the queue to call a delegate on. Each work item runs in an autorelease
/// pool of its own.
class DispatchLane final : public ExecutorContext::Lane {
 public:
  explicit DispatchLane(const std::string& label) : state_(std::make_shared<State>()) {
    dispatch_queue_attr_t attr =
        dispatch_queue_attr_make_with_autorelease_frequency(DISPATCH_QUEUE_SERIAL, DISPATCH_AUTORELEASE_FREQUENCY_WORK_ITEM);
    queue_ = dispatch_queue_create(label.c_str(), attr);
    dispatch_queue_set_specific(queue_, &kKey, state_.get(), nullptr);
  }

  // The queue lives on while work is queued on it.
  ~DispatchLane() override { dispatch_release(queue_); }

  bool post(Job job) override { return enqueue(std::move(job), -1, false); }
  bool postDelayed(double ms, Job job) override { return enqueue(std::move(job), ms, false); }
  bool isCurrent() const override { return dispatch_get_specific(&kKey) == state_.get(); }

  void stop(Job last) override {
    {
      std::lock_guard<std::mutex> g(state_->m);
      if (state_->stopping) return;
      state_->stopping = true;
    }
    state_->dropping.store(true);
    enqueue(std::move(last), -1, true);
  }

  bool waitIdle(double timeoutMs) override {
    std::unique_lock<std::mutex> l(state_->m);
    return state_->cv.wait_for(l, std::chrono::duration<double, std::milli>(timeoutMs),
                               [&] { return state_->pending == 0; });
  }

  bool waitStopped(double timeoutMs) override {
    std::unique_lock<std::mutex> l(state_->m);
    return state_->cv.wait_for(l, std::chrono::duration<double, std::milli>(timeoutMs),
                               [&] { return state_->stopped; });
  }

  void* queue() const override { return queue_; }

 private:
  struct State {
    std::mutex m;
    std::condition_variable cv;
    size_t pending = 0;
    bool stopping = false;
    bool stopped = false;
    std::atomic<bool> dropping{false};
  };

  struct Item {
    std::shared_ptr<State> state;
    Job job;
    bool last;
  };

  static inline char kKey = 0;

  bool enqueue(Job job, double ms, bool last) {
    {
      std::lock_guard<std::mutex> g(state_->m);
      if (state_->stopping && !last) return false;
      state_->pending++;
    }

    auto* item = new Item{state_, std::move(job), last};
    if (ms < 0)
      dispatch_async_f(queue_, item, &DispatchLane::run);
    else
      dispatch_after_f(dispatch_time(DISPATCH_TIME_NOW, static_cast<int64_t>(ms * 1e6)), queue_, item, &DispatchLane::run);
    return true;
  }

  static void run(void* context) {
    std::unique_ptr<Item> item(static_cast<Item*>(context));
    State& state = *item->state;

    // What is queued after a stop is dropped: destroyed here, unrun.
    if (item->job && (item->last || !state.dropping.load())) item->job();
    item->job = nullptr;

    std::lock_guard<std::mutex> g(state.m);
    state.pending--;
    if (item->last) state.stopped = true;
    state.cv.notify_all();
  }

  std::shared_ptr<State> state_;
  dispatch_queue_t queue_;
};

#endif

std::unique_ptr<ExecutorContext::Lane> makeLane(const std::string& label) {
#if defined(__APPLE__)
  return std::make_unique<DispatchLane>(label);
#else
  (void)label;
  return std::make_unique<WorkerLane>();
#endif
}

}  // namespace

ExecutorContext::ExecutorContext(std::string label)
    : label_(std::move(label)), traceName_(trace::intern(label_)) {}

std::shared_ptr<ExecutorContext> ExecutorContext::create(std::string label) {
  std::shared_ptr<ExecutorContext> context(new ExecutorContext(std::move(label)));
  context->makeRoot();
  context->lane_ = makeLane(context->label_);
  return context;
}

ExecutorContext::~ExecutorContext() { shutdown(); }

void* ExecutorContext::platformQueue() const { return lane_->queue(); }

bool ExecutorContext::execute(Job job) {
  if (stopping_.load()) return false;

  return lane_->post(std::move(job));
}

bool ExecutorContext::dispatch(Job job) {
  if (stopping_.load()) return false;

  // A turn whose context is gone is dropped, destroyed on the lane.
  std::weak_ptr<ExecutorContext> weak = std::static_pointer_cast<ExecutorContext>(shared_from_this());
  return lane_->post([weak, job = std::move(job)]() mutable {
    if (auto self = weak.lock()) self->runTurn(job);
  });
}

bool ExecutorContext::dispatchDelayed(double ms, Job job) {
  if (stopping_.load()) return false;

  std::weak_ptr<ExecutorContext> weak = std::static_pointer_cast<ExecutorContext>(shared_from_this());
  return lane_->postDelayed(ms, [weak, job = std::move(job)]() mutable {
    if (auto self = weak.lock()) self->runTurn(job);
  });
}

bool ExecutorContext::onExecutor() const { return lane_->isCurrent(); }

void ExecutorContext::shutdown() {
  if (stopping_.exchange(true)) return;

  // Expired when called from the destructor: the root is then disposed
  // outside a turn.
  std::weak_ptr<ExecutionContext> weak = weak_from_this();

  lane_->stop([weak, root = root()] {
    Job dispose = [root] {
      if (auto e = root->dispose()) reportUncaught(e, "scope");
    };

    if (auto self = weak.lock()) {
      static_cast<ExecutorContext&>(*self).runTurn(dispose);
    } else {
      dispose();
    }
  });
}

bool ExecutorContext::waitIdle(double timeoutMs) { return lane_->waitIdle(timeoutMs); }

bool ExecutorContext::waitStopped(double timeoutMs) { return lane_->waitStopped(timeoutMs); }

}  // namespace lucent
