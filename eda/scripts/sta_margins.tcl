# Margins for what the corners do not cover. The values are examples chosen
# for the course; a real project takes them from the foundry and its own rules.

# Variation inside one chip: paths that must be early run 5% faster than the
# corner says, paths that must be late run 5% slower.
set_timing_derate -early 0.95
set_timing_derate -late 1.05

# The clock edge itself wanders (jitter), and some margin is kept in hand.
set_clock_uncertainty -setup 0.10 [all_clocks]
set_clock_uncertainty -hold 0.05 [all_clocks]
