import { araknet } from "@/lib/data/araknet/client";

/* How a browser wallet reaches Araknet's paymaster node. GET /api/wallet/node answers
   with the live values; if that call fails, the deployment's known values are used, so
   a slow backend never strands someone who already has a channel. */

export interface AraknetNode {
  pubkey: string;
  /** TCP address, for Fiber nodes run on a computer */
  nodeAddress: string | null;
  /** secure WebSocket address, the only kind a browser can dial */
  wssAddress: string;
  /** browser channels Araknet can still accept (null: not limited or not known) */
  channelSlotsLeft: number | null;
  minChannelCkb: number;
  recommendedCkb: number;
}

const PAYMASTER_PEER_ID = "QmfAQ3R3HzB45RFbCuJtLsGAnYhHT2m2kx3CWk8AiBvaw4";
const KNOWN: AraknetNode = {
  pubkey: "03f640d96843855716946767be5dd3f5d1f21a09d0eff263585060c30657beb0a3",
  nodeAddress: `/ip4/51.21.195.212/tcp/8228/p2p/${PAYMASTER_PEER_ID}`,
  wssAddress: `/dns4/fiber.51-21-195-212.sslip.io/tcp/443/wss/p2p/${PAYMASTER_PEER_ID}`,
  channelSlotsLeft: null,
  minChannelCkb: 100,
  recommendedCkb: 200,
};

export async function fetchAraknetNode(): Promise<AraknetNode> {
  try {
    const r = await araknet<Partial<AraknetNode>>("/api/wallet/node");
    if (typeof r.pubkey !== "string" || typeof r.wssAddress !== "string" || !r.wssAddress) return KNOWN;
    return {
      pubkey: r.pubkey.replace(/^0x/, ""),
      nodeAddress: r.nodeAddress ?? null,
      wssAddress: r.wssAddress,
      channelSlotsLeft: typeof r.channelSlotsLeft === "number" ? r.channelSlotsLeft : null,
      minChannelCkb: Number(r.minChannelCkb) || KNOWN.minChannelCkb,
      recommendedCkb: Number(r.recommendedCkb) || KNOWN.recommendedCkb,
    };
  } catch {
    return KNOWN;
  }
}
