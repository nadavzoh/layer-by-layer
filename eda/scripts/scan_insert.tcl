# Put scan into a design in the middle of the open-source flow.
#
# The flow runs this file right after its first global placement and before it
# places the pins, when it is given as POST_GLOBAL_PLACE_SKIP_IO_TCL. By then the
# flip-flops have rough positions, so the chain can be ordered by where they sit,
# and the new scan pins are placed with all the others in the next step.
#
# SCAN_CHAINS in the environment sets the number of chains. The default is one.

set chains 1
if { [info exists ::env(SCAN_CHAINS)] } { set chains $::env(SCAN_CHAINS) }

set_dft_config -max_chains $chains
report_dft_config

# Replace every flip-flop with the scan flip-flop of the same kind.
scan_replace

# Decide the chains, then wire them: scan input, scan enable and scan output.
execute_dft_plan
report_dft_plan -verbose
