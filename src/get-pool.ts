import { Connection, PublicKey, Cluster } from "@solana/web3.js";
import DLMM from "@meteora-ag/dlmm";
import { WSOL_MINT, CUSTOM_TOKEN_MINT } from "./shared";

const RPC_ENDPOINT = "https://api.devnet.solana.com";
const connection = new Connection(RPC_ENDPOINT, "confirmed");

async function getPoolAddress(connection: Connection): Promise<PublicKey> {
  try {
    const poolAddress = await DLMM.getCustomizablePermissionlessLbPairIfExists(
      connection,
      WSOL_MINT,
      CUSTOM_TOKEN_MINT,
      { cluster: "devnet" as Cluster }
    );
    if (!poolAddress) {
      throw new Error("Pool không tồn tại! Hãy chạy create-pool.ts trước.");
    }
    return poolAddress;
  } catch (error) {
    console.error("Lỗi lấy pool address:", error);
    throw error;
  }
}

async function main() {
  const poolAddress = await getPoolAddress(connection);
  console.log("Pool Address:", poolAddress.toBase58());
}

main().catch((err) => console.error(err));
