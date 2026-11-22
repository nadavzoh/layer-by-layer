// A memory built from flip-flops, with the ports of the SKY130 OpenRAM macro
// sky130_sram_1rw1r_64x256_8: 256 words of 64 bits, one port that reads and
// writes with a write mask per byte, and a second port that only reads.
// The macro has a clock per port. This version uses one clock for both.

module flop_ram (
    input             clk,
    // Port 0: read and write
    input             csb0,    // chip select, active low
    input             web0,    // write enable, active low
    input      [7:0]  wmask0,  // one bit per byte of the word
    input      [7:0]  addr0,
    input      [63:0] din0,
    output reg [63:0] dout0,
    // Port 1: read only
    input             csb1,    // chip select, active low
    input      [7:0]  addr1,
    output reg [63:0] dout1
);

  reg [63:0] mem [0:255];
  integer i;

  always @(posedge clk) begin
    if (!csb0 && !web0) begin
      for (i = 0; i < 8; i = i + 1) begin
        if (wmask0[i]) mem[addr0][i*8 +: 8] <= din0[i*8 +: 8];
      end
    end
    if (!csb0 && web0) dout0 <= mem[addr0];
    if (!csb1) dout1 <= mem[addr1];
  end

endmodule
