import { 
  Cluster, Transaction, PublicKey, SystemProgram, 
  TransactionInstruction, Connection 
} from "@solana/web3.js";
import BN from 'bn.js';
import DLMM from "@meteora-ag/dlmm";
import { 
  getConnection, getPoolAddress, positionKeypair, 
  slippage, owner, getStrategy, WSOL_MINT 
} from "./shared";
import { 
  TOKEN_PROGRAM_ID, getAssociatedTokenAddress, 
  createAssociatedTokenAccountInstruction, getAccount, 
  createSyncNativeInstruction, ASSOCIATED_TOKEN_PROGRAM_ID 
} from "@solana/spl-token";

async function getTokenProgram(connection: Connection, mint: PublicKey): Promise<PublicKey> {
  const info = await connection.getAccountInfo(mint);
  if (!info) throw new Error('Mint not found');
  return info.owner;
}

async function addLiquidity() {
  const connection = await getConnection();
  const poolAddress = await getPoolAddress(connection);
  const dlmmPool = await DLMM.create(connection, poolAddress, { cluster: "devnet" as Cluster });

  console.log("User public key:", owner.publicKey.toString());

  // Amounts
  const solAmount = new BN(100_000_000);     // 0.1 SOL
  const customAmount = new BN(100_000_000);  // 100M units (adjust to decimals)

  const tokenXMint = (dlmmPool as any).lbPair.tokenXMint as PublicKey;
  const tokenYMint = (dlmmPool as any).lbPair.tokenYMint as PublicKey;

  const isXMintSol = tokenXMint.equals(WSOL_MINT);
  const isYMintSol = tokenYMint.equals(WSOL_MINT);

  const totalXAmount = isXMintSol ? solAmount : customAmount;
  const totalYAmount = isYMintSol ? solAmount : customAmount;

  // Get correct token program
  const tokenXProgram = await getTokenProgram(connection, tokenXMint);
  const tokenYProgram = await getTokenProgram(connection, tokenYMint);

  // ATAs
  const ataX = await getAssociatedTokenAddress(tokenXMint, owner.publicKey, false, tokenXProgram, ASSOCIATED_TOKEN_PROGRAM_ID);
  const ataY = await getAssociatedTokenAddress(tokenYMint, owner.publicKey, false, tokenYProgram, ASSOCIATED_TOKEN_PROGRAM_ID);

  console.log("ATA X:", ataX.toString());
  console.log("ATA Y:", ataY.toString());

  let createIxs: TransactionInstruction[] = [];
  let wrapIxs: TransactionInstruction[] = [];

  let balanceX = new BN(0);
  let balanceY = new BN(0);

  // Check ATA + balance X
  try {
    const accountX = await getAccount(connection, ataX, 'confirmed', tokenXProgram as any);
    balanceX = new BN(accountX.amount);
  } catch (e: any) {
    createIxs.push(createAssociatedTokenAccountInstruction(owner.publicKey, ataX, owner.publicKey, tokenXMint, tokenXProgram, ASSOCIATED_TOKEN_PROGRAM_ID));
  }

  // Check ATA + balance Y
  try {
    const accountY = await getAccount(connection, ataY, 'confirmed', tokenYProgram as any);
    balanceY = new BN(accountY.amount);
  } catch (e: any) {
    createIxs.push(createAssociatedTokenAccountInstruction(owner.publicKey, ataY, owner.publicKey, tokenYMint, tokenYProgram, ASSOCIATED_TOKEN_PROGRAM_ID));
  }

  // Wrap SOL if needed
  if (isXMintSol) {
    const diffX = totalXAmount.sub(balanceX);
    if (diffX.gt(new BN(0))) {
      wrapIxs.push(
        SystemProgram.transfer({ fromPubkey: owner.publicKey, toPubkey: ataX, lamports: diffX.toNumber() }),
        createSyncNativeInstruction(ataX, TOKEN_PROGRAM_ID)
      );
    }
  } else if (isYMintSol) {
    const diffY = totalYAmount.sub(balanceY);
    if (diffY.gt(new BN(0))) {
      wrapIxs.push(
        SystemProgram.transfer({ fromPubkey: owner.publicKey, toPubkey: ataY, lamports: diffY.toNumber() }),
        createSyncNativeInstruction(ataY, TOKEN_PROGRAM_ID)
      );
    }
  }

  // Check non-SOL balances
  if (!isXMintSol && balanceX.lt(totalXAmount)) throw new Error("Not enough X token balance");
  if (!isYMintSol && balanceY.lt(totalYAmount)) throw new Error("Not enough  Y token balance");

  const strategy = await getStrategy(dlmmPool);
  console.log("Using strategy:", strategy);

  // 🔑 Check if position already exists
  let positionExists = false;
  try {
    const pos = await dlmmPool.getPosition(positionKeypair.publicKey);
    if (pos) positionExists = true;
  } catch (_) {}

  console.log(positionExists ? "🟢 Adding to existing position" : "🆕 Creating new position");

  try {
    const txIxns = positionExists
      ? await dlmmPool.addLiquidityByStrategy({
          positionPubKey: positionKeypair.publicKey,
          totalXAmount,
          totalYAmount,
          strategy,
          user: owner.publicKey,
          slippage,
        })
      : await dlmmPool.initializePositionAndAddLiquidityByStrategy({
          positionPubKey: positionKeypair.publicKey,
          totalXAmount,
          totalYAmount,
          strategy,
          user: owner.publicKey,
          slippage,
        });

    const combinedTx = new Transaction();
    if (createIxs.length) combinedTx.add(...createIxs);
    if (wrapIxs.length) combinedTx.add(...wrapIxs);
    if ((txIxns as any).instructions?.length) combinedTx.add(...(txIxns as any).instructions);

    combinedTx.feePayer = owner.publicKey;
    combinedTx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;

    combinedTx.sign(owner as any, positionKeypair as any);

    const txid = await connection.sendRawTransaction(combinedTx.serialize());
    await connection.confirmTransaction(txid);
    console.log("✅ Liquidity added with tx:", txid);
  } catch (err) {
    console.error("❌ Add liquidity failed:", err);
    throw err;
  }
}

addLiquidity().catch(console.error);
