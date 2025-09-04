import { Cluster, Connection, PublicKey } from "@solana/web3.js";
import DLMM from "@meteora-ag/dlmm";
import BN from "bn.js";
import Decimal from "decimal.js";
import { getConnection, getPoolAddress, positionKeypair } from "./shared";

function formatAmount(raw: BN, decimals: number, precision = 6): string {
    const dec = new Decimal(raw.toString()).div(new Decimal(10).pow(decimals));
    return dec.toFixed(precision);
}

async function getMintDecimals(connection: Connection, mint: PublicKey): Promise<number> {
    const info = await connection.getParsedAccountInfo(mint);
    if (!info.value) throw new Error(`Không tìm thấy mint ${mint.toString()}`);
    const data: any = info.value.data;
    return data.parsed.info.decimals as number;
}

async function checkPosition() {
    const connection = await getConnection();
    const poolAddress = await getPoolAddress(connection);
    const dlmmPool = await DLMM.create(connection, poolAddress, { cluster: "devnet" as Cluster });

    console.log("Pool:", poolAddress.toString());
    console.log("Position NFT:", positionKeypair.publicKey.toString());

    // Fetch position info
    const position = await dlmmPool.getPosition(positionKeypair.publicKey);

    if (!position) {
        console.log("❌ Không tìm thấy position cho NFT này.");
        return;
    }

    console.log("✅ Position đã tìm thấy!");
    console.log("Owner:", position.positionData.owner.toString());
    console.log("Bin range:", position.positionData.lowerBinId, "-", position.positionData.upperBinId);

    const tokenXMint = dlmmPool.lbPair.tokenXMint;
    const tokenYMint = dlmmPool.lbPair.tokenYMint;

    const tokenXDecimals = await getMintDecimals(connection, tokenXMint);
    const tokenYDecimals = await getMintDecimals(connection, tokenYMint);

    // Tổng lượng X/Y đang cung cấp
    const totalX = new BN(position.positionData.totalXAmount);
    const totalY = new BN(position.positionData.totalYAmount);

    console.log("Token X mint:", tokenXMint.toString(), "decimals:", tokenXDecimals);
    console.log("Token Y mint:", tokenYMint.toString(), "decimals:", tokenYDecimals);
    console.log("Total X provided:", formatAmount(totalX, tokenXDecimals));
    console.log("Total Y provided:", formatAmount(totalY, tokenYDecimals));
}

checkPosition().catch(console.error);
