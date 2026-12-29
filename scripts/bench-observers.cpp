// Drives the real dependency-edge implementation without creating an
// execution context. No UI thread, scheduling, rendering or JS is measured.
#include <lucent/reactive.h>
#include <algorithm>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <numeric>
#include <random>
#include <vector>

using namespace lucent::ui::detail;
using Clock = std::chrono::steady_clock;
static double micros(Clock::duration d) { return std::chrono::duration<double, std::micro>(d).count(); }

static void run(int n, bool report) {
  auto source = std::make_shared<Node>(nullptr);
  std::vector<std::shared_ptr<Observer>> observers;
  std::vector<int> order(n);
  std::iota(order.begin(), order.end(), 0);
  std::mt19937 rng(114);
  std::shuffle(order.begin(), order.end(), rng);
  for (int i = 0; i < n; i++) observers.push_back(std::make_shared<Observer>(nullptr, true));

  const auto start = Clock::now();
  for (auto& o : observers) {
    o->track(*source);
    o->finish();
  }
  const auto subscribed = Clock::now();
  for (int i = 0; i < n; i++)
    if (source->observers_.at(i) != observers[i].get()) std::abort();
  const auto tracked = Clock::now();
  for (int i : order) observers[i]->unlinkAll();
  const auto done = Clock::now();
  if (!source->observers_.empty() || source.use_count() != 1) std::abort();
  if (report) std::printf("%d %.6f %.6f\n", n, micros(subscribed - start), micros(done - tracked));
}

int main() {
  for (int n : {16, 128, 512, 1024, 4096, 10000}) {
    for (int i = 0; i < 3; i++) run(n, false);
    for (int i = 0; i < 5; i++) run(n, true);
  }
}
