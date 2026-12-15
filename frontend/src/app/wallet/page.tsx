import type { Metadata } from "next";
import { WalletScreen } from "@/features/wallet/components/wallet-screen";

export const metadata: Metadata = {
  title: "Araknet — A Fiber wallet in this browser",
  description: "Optional: pay for answers from your own Fiber channel, on CKB testnet. Your keys stay in your browser.",
};

export default function WalletPage() {
  return <WalletScreen />;
}
