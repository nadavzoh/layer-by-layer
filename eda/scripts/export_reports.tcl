# Export detailed signoff reports from a finished OpenROAD database + SPEF.
# Invoked inside openroad/orfs container via:
#   openroad -exit /work/scripts/export_reports.tcl
# Env vars required:
#   DESIGN_ODB, DESIGN_SPEF, DESIGN_SDC, LIB_FILE, OUT_DIR

set odb_file  $::env(DESIGN_ODB)
set spef_file $::env(DESIGN_SPEF)
set sdc_file  $::env(DESIGN_SDC)
set lib_file  $::env(LIB_FILE)
set out_dir   $::env(OUT_DIR)

read_liberty $lib_file
read_db $odb_file
read_sdc $sdc_file
if {[file exists $spef_file]} {
    read_spef $spef_file
}

# 1a. Register-to-register Setup & Hold detailed path reports (primary pedagogical paths)
set fp [open "$out_dir/sta_setup_reg2reg.rpt" w]
set _setup_r2r [with_output_to_variable _unused1 {
    report_checks -path_delay max -from [all_registers] -to [all_registers] -format full_clock_expanded -fields {slew cap input_pins net fanout} -digits 4 -group_path_count 12
}]
puts $fp $_unused1
close $fp

set fp [open "$out_dir/sta_hold_reg2reg.rpt" w]
with_output_to_variable _hold_r2r {
    report_checks -path_delay min -from [all_registers] -to [all_registers] -format full_clock_expanded -fields {slew cap input_pins net fanout} -digits 4 -group_path_count 12
}
puts $fp $_hold_r2r
close $fp

# 1b. General Setup & Hold detailed paths (fallback + I/O paths)
set fp [open "$out_dir/sta_setup_paths.rpt" w]
with_output_to_variable _setup {
    report_checks -path_delay max -format full_clock_expanded -fields {slew cap input_pins net fanout} -digits 4 -group_path_count 10
}
puts $fp $_setup
close $fp

set fp [open "$out_dir/sta_hold_paths.rpt" w]
with_output_to_variable _hold {
    report_checks -path_delay min -format full_clock_expanded -fields {slew cap input_pins net fanout} -digits 4 -group_path_count 10
}
puts $fp $_hold
close $fp

# 2. Summary WNS/TNS and all endpoint slacks for histogram
set fp [open "$out_dir/sta_summary.rpt" w]
with_output_to_variable _wns {
    report_wns -digits 4
    report_tns -digits 4
    report_worst_slack -max -digits 4
    report_worst_slack -min -digits 4
}
puts $fp $_wns
close $fp

set fp [open "$out_dir/sta_endpoints.rpt" w]
with_output_to_variable _ep {
    report_checks -path_delay max -format summary -digits 4 -group_path_count 2000
}
puts $fp $_ep
close $fp

# 3. Power report
set fp [open "$out_dir/sta_power.rpt" w]
with_output_to_variable _pwr {
    report_power -digits 6
}
puts $fp $_pwr
close $fp

# 4. Antenna check report
set fp [open "$out_dir/antennas.rpt" w]
with_output_to_variable _ant {
    check_antennas -verbose
}
puts $fp $_ant
close $fp

# 5. PDNSim IR Drop analysis (VDD power grid)
set fp [open "$out_dir/ir_drop.rpt" w]
set vdd_csv "$out_dir/vdd_ir_drop.csv"
if {[catch {
    set_pdnsim_net_voltage -net VDD -voltage 1.8
    set_pdnsim_net_voltage -net VSS -voltage 0.0
    with_output_to_variable _ir {
        analyze_power_grid -net VDD -voltage_file $::vdd_csv
    }
    puts $fp $_ir
} err]} {
    puts $fp "PDNSim skipped or error: $err"
}
close $fp

# 6. Export final DEF explicitly
write_def "$out_dir/6_final.def"
