import {
  Cluster,
  Transaction,
  Connection,
} from "@solana/web3.js";
import BN from "bn.js";
import DLMM from "@meteora-ag/dlmm";
import {
  getConnection,
  getPoolAddress,
  positionKeypair,
  owner,
} from "./shared";

async function removeLiquidity() {
  const connection: Connection = await getConnection();
  const poolAddress = await getPoolAddress(connection);
  const dlmmPool = await DLMM.create(connection, poolAddress, {
    cluster: "devnet" as Cluster,
  });

  console.log("User:", owner.publicKey.toBase58());
  console.log("Position:", positionKeypair.publicKey.toBase58());

  // Lấy thông tin position
  const position = await dlmmPool.getPosition(positionKeypair.publicKey);
  if (!position) {
    throw new Error("❌ Position not exists");
  }

  const lower = position.positionData.lowerBinId;
  const upper = position.positionData.upperBinId;

  console.log("Removing liquidity bins:", lower, "-", upper);

  // 100% thanh khoản = 10000 bps
  const bps = new BN(10_000);

  try {
    const txs = await dlmmPool.removeLiquidity({
      user: owner.publicKey,
      position: positionKeypair.publicKey,
      fromBinId: lower,
      toBinId: upper,
      bps,
      shouldClaimAndClose: true, 
      skipUnwrapSOL: false,       
    });

    for (const tx of txs) {
      tx.feePayer = owner.publicKey;
      tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;

      tx.sign(owner as any);

      const txid = await connection.sendRawTransaction(tx.serialize());
      await connection.confirmTransaction(txid);
      console.log("✅ Liquidity removed with tx:", txid);
    }
  } catch (err) {
    console.error("❌ Remove liquidity failed:", err);
    throw err;
  }
}

removeLiquidity().catch(console.error);
