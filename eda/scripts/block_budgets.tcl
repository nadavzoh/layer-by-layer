# Time the paths that cross the edge of a finished block, for several ways of
# sharing the clock period between the block and whatever is outside it.
#
# Run inside the OpenROAD flow image with these directories mounted:
#   /pdk  the Liberty libraries
#   /r    the results of the flow for one design
#   /out  where args.tcl is read from
#
# args.tcl sets: period (ns), io_clock (the clock the pins are timed against),
# clock_port, and shares (the list of percentages to try).

source /out/args.tcl

read_liberty /pdk/sky130_fd_sc_hd__tt_025C_1v80.lib
read_db /r/6_final.odb
read_sdc /r/6_final.sdc
read_spef /r/6_final.spef

set ins [list]
foreach port [all_inputs] {
  if { [get_full_name $port] ne $clock_port } { lappend ins $port }
}
set outs [all_outputs]
set launch [all_registers -clock_pins]
set capture [all_registers -data_pins]

puts "PORTS [llength $ins] [llength $outs]"

# The three kinds of path that touch a pin, each as a list of endpoints.
proc kinds {} {
  global ins outs launch capture
  foreach {name from to} [list in2reg $ins $capture reg2out $launch $outs in2out $ins $outs] {
    puts "KIND $name"
    report_checks -path_delay max -from $from -to $to -format end -group_path_count 100000 -digits 4
  }
}

# First as the flow left the constraints.
puts "SHARE as-built"
kinds

# Then with the same share of the period kept for the outside on both sides.
foreach share $shares {
  set delay [expr { $period * $share / 100.0 }]
  set_input_delay $delay -clock $io_clock $ins
  set_output_delay $delay -clock $io_clock $outs
  puts "SHARE $share"
  kinds
}

# The slowest path of each kind in full, with nothing kept for the outside.
set_input_delay 0 -clock $io_clock $ins
set_output_delay 0 -clock $io_clock $outs
foreach {name from to} [list in2reg $ins $capture reg2out $launch $outs in2out $ins $outs] {
  puts "FULL $name"
  report_checks -path_delay max -from $from -to $to -format full_clock_expanded -digits 4
}
