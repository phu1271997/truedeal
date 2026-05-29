import { createClient, createAccount } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import { TransactionStatus } from "genlayer-js/types";

// Default hardcoded address (reads from environment file or defaults to empty)
export const DEFAULT_CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS || "";

/**
 * Returns the currently active contract address.
 * Prioritizes user settings in localStorage over the hardcoded default.
 */
export function getContractAddress() {
  const saved = localStorage.getItem("truedeal_contract_address");
  return saved || DEFAULT_CONTRACT_ADDRESS;
}

/**
 * Updates the saved contract address in localStorage.
 */
export function setContractAddress(addr) {
  if (addr) {
    localStorage.setItem("truedeal_contract_address", addr.trim());
  } else {
    localStorage.removeItem("truedeal_contract_address");
  }
}

// Generate/initialize simulated account for developer signatures
const account = createAccount();

export const client = createClient({ chain: studionet, account });

/**
 * Internal write wrapper that retrieves the active address and executes transaction.
 */
async function write(fn, args, valueWei = 0n) {
  const contractAddr = getContractAddress();
  if (!contractAddr || contractAddr === "0x...") {
    throw new Error("Contract Address is not configured! Please set it in the top settings panel.");
  }
  
  const tx = await client.writeContract({
    address: contractAddr,
    functionName: fn,
    args,
    value: BigInt(valueWei),
  });
  
  return client.waitForTransactionReceipt({ hash: tx, status: TransactionStatus.FINALIZED });
}

export async function createListing(description, listingUrl) {
  return write("create_listing", [description, listingUrl]);
}

export async function fundDeal(dealId, amountWei) {
  return write("fund_deal", [dealId], amountWei);
}

export async function markShipped(dealId) {
  return write("mark_shipped", [dealId]);
}

export async function confirmReceived(dealId) {
  return write("confirm_received", [dealId]);
}

export async function openDispute(dealId, url) {
  return write("open_dispute", [dealId, url]);
}

export async function resolveDispute(dealId) {
  return write("resolve_dispute", [dealId]);
}

export async function getDeal(dealId) {
  const contractAddr = getContractAddress();
  if (!contractAddr || contractAddr === "0x...") {
    throw new Error("Contract Address is not configured!");
  }
  
  const raw = await client.readContract({
    address: contractAddr,
    functionName: "get_deal",
    args: [dealId],
  });
  
  return JSON.parse(raw);
}

export async function getDealCount() {
  const contractAddr = getContractAddress();
  if (!contractAddr || contractAddr === "0x...") {
    throw new Error("Contract Address is not configured!");
  }
  
  const count = await client.readContract({
    address: contractAddr,
    functionName: "get_deal_count",
    args: [],
  });
  
  return BigInt(count);
}
