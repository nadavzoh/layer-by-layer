// A small always-on wrapper around gcd, written for this course to show
// power intent. The gcd block inside can be switched off, and the wrapper
// keeps the last result while it is. Nothing in this file mentions power:
// the supplies, the switch and the isolation are described in sleepy_top.upf.
module sleepy_top (
    input             clk,
    input             reset,
    input      [15:0] a,
    input      [15:0] b,
    input             start,
    output reg        ready,
    output reg [15:0] result,
    output reg        valid
);
  wire [15:0] resp_msg;
  wire        resp_val;
  wire        req_rdy;

  gcd u_gcd (
      .clk     (clk),
      .reset   (reset),
      .req_msg ({a, b}),
      .req_val (start),
      .req_rdy (req_rdy),
      .resp_msg(resp_msg),
      .resp_val(resp_val),
      .resp_rdy(1'b1)
  );

  always @(posedge clk) begin
    if (reset) begin
      ready  <= 1'b0;
      result <= 16'd0;
      valid  <= 1'b0;
    end else begin
      ready <= req_rdy;
      valid <= resp_val;
      if (resp_val) result <= resp_msg;
    end
  end
endmodule
