/* The wallet's on-chain side, through CCC (@ckb-ccc/core): its CKB testnet address and
   balance, read from a public CKB testnet RPC. Loaded on demand, in the browser only. */

export interface WalletChain {
  address: string;
  /** spendable on-chain CKB at the address, in shannons */
  balance: () => Promise<bigint>;
  /** the address's lock script, in the shape Fiber's API takes */
  lock: { code_hash: string; hash_type: "data" | "type" | "data1" | "data2"; args: string };
}

const cache = new Map<string, Promise<WalletChain>>();

export function walletChain(ckbKeyHex: string): Promise<WalletChain> {
  let p = cache.get(ckbKeyHex);
  if (!p) {
    p = (async () => {
      const { ccc } = await import("@ckb-ccc/core");
      const client = new ccc.ClientPublicTestnet();
      const signer = new ccc.SignerCkbPrivateKey(client, "0x" + ckbKeyHex);
      const addressObj = await signer.getRecommendedAddressObj();
      const script = addressObj.script;
      return {
        address: await signer.getRecommendedAddress(),
        balance: async () => BigInt(await client.getBalance([script])),
        lock: { code_hash: script.codeHash, hash_type: script.hashType as WalletChain["lock"]["hash_type"], args: script.args },
      };
    })();
    p.catch(() => cache.delete(ckbKeyHex));
    cache.set(ckbKeyHex, p);
  }
  return p;
}

/* "200 CKB", "137.5 CKB" — exact, never rounded up */
export function ckb(shannons: bigint): string {
  const whole = shannons / 100_000_000n;
  const frac = (shannons % 100_000_000n).toString().padStart(8, "0").replace(/0+$/, "").slice(0, 4);
  return `${whole.toLocaleString("en-US")}${frac ? "." + frac : ""} CKB`;
}

export const EXPLORER_TX = "https://testnet.explorer.nervos.org/transaction/";
export const EXPLORER_ADDRESS = "https://testnet.explorer.nervos.org/address/";
export const FAUCET_URL = "https://faucet.nervos.org";
