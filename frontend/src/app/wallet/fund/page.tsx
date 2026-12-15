import type { Metadata } from "next";
import { FundPage } from "@/features/wallet/components/fund-page";

export const metadata: Metadata = {
  title: "Araknet — Fund your browser wallet",
  description: "Send testnet CKB to your browser Fiber wallet from JoyID, MetaMask, UniSat, OKX and other CKB wallets.",
};

export default function WalletFundPage() {
  return <FundPage />;
}
