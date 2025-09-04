import { Connection, Keypair, PublicKey, Cluster } from "@solana/web3.js";
import BN from 'bn.js';
import fs from 'fs';
import os from 'os';
import DLMM, { ActivationType, StrategyType } from "@meteora-ag/dlmm";
import {
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountInstruction,
  getAssociatedTokenAddress,
  getAccount,
  NATIVE_MINT
} from '@solana/spl-token';
import path from "path";

export const RPC_ENDPOINT = "https://api.devnet.solana.com";
export const WSOL_MINT = NATIVE_MINT;
export const CUSTOM_TOKEN_MINT = new PublicKey("FUQdkvD5M76SkqMXwXtpzzRTiU87HjTkXuPRgghNNfmt"); 

if (CUSTOM_TOKEN_MINT.toString() === "YOUR_CUSTOM_TOKEN_MINT_ADDRESS_HERE") {
  throw new Error("Change CUSTOM_TOKEN_MINT with real mint address!");
}

export const owner = getKeypairFromFile(`${os.homedir()}/.config/solana/id.json`);

export const binStep = new BN(25);
export const feeBps = new BN(30);

export const activationType = ActivationType.Timestamp;
export const activationPoint = new BN(Math.floor(Date.now() / 1000) + 3600); // delay 1h
export const hasAlphaVault = false;
export const creatorPoolOnOffControl = false;

const POSITION_KEYPAIR_PATH = path.join(os.homedir(), ".config/solana/position.json");

export function loadOrCreatePositionKeypair(): Keypair {
  if (fs.existsSync(POSITION_KEYPAIR_PATH)) {
    const secret = JSON.parse(fs.readFileSync(POSITION_KEYPAIR_PATH, "utf-8"));
    return Keypair.fromSecretKey(new Uint8Array(secret));
  } else {
    const kp = Keypair.generate();
    fs.writeFileSync(POSITION_KEYPAIR_PATH, JSON.stringify(Array.from(kp.secretKey)));
    console.log("Created new position keypair:", kp.publicKey.toString());
    return kp;
  }
}

export const positionKeypair = loadOrCreatePositionKeypair();
export const totalXAmount = new BN(1_000_000_000); // 1 SOL
// export const totalYAmount = new BN(100_000_000); //
export const slippage = 0.5;

export const swapInAmount = new BN(10_000_000); // 0.01 SOL
export const minOutAmount = new BN(9_900_000);
export const swapForY = true;

export const strategy = {
  strategyType: StrategyType.Spot,
  minBinId: 8388600,
  maxBinId: 8388620,
};

export async function getStrategy(dlmmPool: DLMM): Promise<{ strategyType: StrategyType; minBinId: number; maxBinId: number }> {
  const activeBin = await dlmmPool.getActiveBin();
  const activeBinId = activeBin.binId;

  const minBinId = activeBinId - 10;
  const maxBinId = activeBinId + 10;

  return {
    strategyType: StrategyType.Spot,
    minBinId,
    maxBinId,
  };
}
export async function getConnection(): Promise<Connection> {
  return new Connection(RPC_ENDPOINT, "confirmed");
}

export async function getPoolAddress(connection: Connection): Promise<PublicKey> {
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

export function getKeypairFromFile(filePath: string): Keypair {
  return Keypair.fromSecretKey(
    Uint8Array.from(
      JSON.parse(
        fs.readFileSync(filePath.toString(), "utf-8")
      )
    )
  );
}