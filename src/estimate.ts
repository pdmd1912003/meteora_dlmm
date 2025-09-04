import { Cluster, PublicKey } from "@solana/web3.js";
import DLMM from "@meteora-ag/dlmm";
import BN from "bn.js";
import Decimal from "decimal.js";
import { getConnection, getPoolAddress, slippage } from "./shared";

function formatAmount(raw: BN, decimals: number, precision = 6): string {
  const dec = new Decimal(raw.toString()).div(new Decimal(10).pow(decimals));
  return dec.toFixed(precision);
}

async function estimate() {
  const connection = await getConnection();
  const poolAddress = await getPoolAddress(connection);
  const dlmmPool = await DLMM.create(connection, poolAddress, {
    cluster: "devnet" as Cluster,
  });

  console.log("Pool:", poolAddress.toString());

  // ----- Config -----
  const swapForY = true; 
  const useExactIn = false;

  const inAmount = new BN(1_000_000_000); 
  const outAmount = new BN(500_000_000); 

  const binArrays = await dlmmPool.getBinArrayForSwap(swapForY);

  if (useExactIn) {
    const quote = await dlmmPool.swapQuote(
      inAmount,
      swapForY,
      new BN(slippage),  
      binArrays,
      true        // allow partial fill
    );

    console.log("=== SwapQuote (ExactIn) ===");
    console.log("Input amount:", inAmount.toString());
    console.log("Estimated output:", quote.outAmount.toString());
    console.log("Price impact:", quote.priceImpact.toString(), "%");
    console.log("Min output (after slippage):", quote.minOutAmount.toString());
  } else {
    const quoteOut = await dlmmPool.swapQuoteExactOut(
      outAmount,
      swapForY,
      new BN(slippage),
      binArrays
    );

    console.log("=== SwapQuoteExactOut (ExactOut) ===");
    console.log("Desired output:", outAmount.toString());
    console.log("Required input:", quoteOut.inAmount.toString());
    console.log("Price impact:", quoteOut.priceImpact.toString(), "%");
    console.log("Max input (after slippage):", quoteOut.maxInAmount.toString());
  }
}

estimate().catch(console.error);
