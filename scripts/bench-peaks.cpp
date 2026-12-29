// Feed the generated Lucent module a deterministic, preallocated sensor stream.
#include "m_lucent_u2d_sensors_u2f_peaks.h"
#include <chrono>
#include <cstdio>
#include <vector>

using Sample = lucent::Ref<lucent_app::S_Peak>;

int main() {
  std::vector<Sample> input;
  for (int i = 0; i < 100003; ++i) {
    auto p = std::make_shared<lucent_app::S_Peak>();
    p->timestamp = i;
    p->x = (i * 17) % 97;
    p->y = (i * 13) % 101;
    p->z = (i * 7) % 19;
    input.push_back(p);
  }
  std::vector<int> peaks;
  peaks.reserve(1000);
  for (int round = -3; round < 5; ++round) {
    peaks.clear();
    auto receive = lucent_app::m_lucent_u2d_sensors_u2f_peaks::peakWindow(
        100, lucent::Fn<void(Sample)>([&](Sample p) { peaks.push_back(static_cast<int>(p->timestamp)); }));
    auto start = std::chrono::steady_clock::now();
    for (const auto& sample : input) receive(sample);
    auto elapsed = std::chrono::steady_clock::now() - start;
    if (round < 0) continue;
    std::printf("%.3f", std::chrono::duration<double, std::micro>(elapsed).count());
    for (int i : peaks) std::printf(" %d", i);
    std::puts("");
  }
}
