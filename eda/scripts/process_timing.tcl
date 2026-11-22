# Time one finished layout with the typical libraries of its process and
# print the figures the Modern Processes topic compares.
#
# Run inside the OpenROAD flow image with these directories mounted:
#   /r    the results of the flow for the design
#   /out  holds args.tcl, which sets `libs` to the list of Liberty files

source /out/args.tcl
foreach lib $libs { read_liberty $lib }
read_db /r/6_final.odb
read_sdc /r/6_final.sdc
read_spef /r/6_final.spef

puts "PERIOD [get_property [lindex [all_clocks] 0] period]"
puts "SLACK [sta::worst_slack -max]"
# The shortest clock period this layout would meet, by the timer's own search.
report_clock_min_period
report_power
report_design_area
