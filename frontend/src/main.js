import { 
  getContractAddress, 
  setContractAddress, 
  client, 
  createListing, 
  fundDeal, 
  markShipped, 
  confirmReceived, 
  openDispute, 
  resolveDispute, 
  getDeal, 
  getDealCount 
} from "./genlayer.js";

// ==========================================================================
// 1. Web3 Utilities (GEN <-> Wei conversion without external libraries)
// ==========================================================================

function genToWei(genVal) {
  const cleanVal = String(genVal).trim();
  const parts = cleanVal.split(".");
  const integerPart = parts[0] || "0";
  const cents = parts[1] || "";
  const paddedCents = cents.padEnd(18, "0").slice(0, 18);
  return BigInt(integerPart + paddedCents);
}

function weiToGen(weiVal) {
  const weiStr = String(weiVal).padStart(19, "0");
  const integerPart = weiStr.slice(0, -18);
  const cents = weiStr.slice(-18).replace(/0+$/, "");
  return cents ? `${integerPart}.${cents}` : integerPart;
}

function formatAddress(addr) {
  if (!addr) return "--";
  const str = String(addr);
  if (str.length <= 12) return str;
  return `${str.slice(0, 6)}...${str.slice(-4)}`;
}

// ==========================================================================
// 2. Global State and DOM References
// ==========================================================================

const activeAddress = client.account?.address || "0x0000000000000000000000000000000000000000";

// Navigation
const tabButtons = document.querySelectorAll(".nav-tab");
const tabContents = document.querySelectorAll(".tab-content");

// Settings Drawer
const toggleSettingsBtn = document.getElementById("toggle-settings-btn");
const closeSettingsBtn = document.getElementById("close-settings-btn");
const settingsDrawer = document.getElementById("settings-drawer");
const contractAddressInput = document.getElementById("contract-address-input");
const saveSettingsBtn = document.getElementById("save-settings-btn");

// Global Stats & Loader
const statTotalDeals = document.getElementById("stat-total-deals");
const statWalletAddress = document.getElementById("stat-wallet-address");
const globalLoader = document.getElementById("global-loader");
const loaderTitle = document.getElementById("loader-title");
const loaderMessage = document.getElementById("loader-message");
const loaderConsensusBadge = document.getElementById("loader-consensus-badge");
const loaderTxDetails = document.getElementById("loader-tx-details");
const loaderTxHash = document.getElementById("loader-tx-hash");

// Toast Notification
const toast = document.getElementById("toast");
const toastIcon = document.getElementById("toast-icon");
const toastText = document.getElementById("toast-text");

// Query / Lookup
const dealLookupForm = document.getElementById("deal-lookup-form");
const lookupDealId = document.getElementById("lookup-deal-id");
const dealResultContainer = document.getElementById("deal-result-container");
const dealDisplayId = document.getElementById("deal-display-id");
const dealStatusBadge = document.getElementById("deal-status-badge");
const dealDisplayAmount = document.getElementById("deal-display-amount");
const dealDisplaySeller = document.getElementById("deal-display-seller");
const dealDisplayBuyer = document.getElementById("deal-display-buyer");
const dealDisplayDescription = document.getElementById("deal-display-description");

// Image Previews
const dealDisplayListingLink = document.getElementById("deal-display-listing-link");
const dealDisplayListingImg = document.getElementById("deal-display-listing-img");
const dealDisplayEvidenceLink = document.getElementById("deal-display-evidence-link");
const dealDisplayEvidenceImg = document.getElementById("deal-display-evidence-img");
const evidenceImageColumn = document.getElementById("evidence-image-column");

// Verdict Panel
const verdictBlock = document.getElementById("verdict-block");
const verdictAsDescribedBadge = document.getElementById("verdict-as-described-badge");
const verdictSellerShare = document.getElementById("verdict-seller-share");
const verdictBuyerRefund = document.getElementById("verdict-buyer-refund");
const verdictRefundBar = document.getElementById("verdict-refund-bar");
const verdictDisplayReasoning = document.getElementById("verdict-display-reasoning");

// Action Panel
const dealActionPanel = document.getElementById("deal-action-panel");
const dealActionsWrapper = document.getElementById("deal-actions-wrapper");

// Forms
const createListingForm = document.getElementById("create-listing-form");
const fundDealForm = document.getElementById("fund-deal-form");
const disputeDealForm = document.getElementById("dispute-deal-form");

// ==========================================================================
// 3. UI Helpers & Loaders
// ==========================================================================

function showToast(message, isError = false) {
  toastText.textContent = message;
  if (isError) {
    toast.style.borderColor = "rgba(244, 63, 94, 0.4)";
    toastIcon.className = "fa-solid fa-circle-xmark text-rose";
    toastIcon.style.color = "#fb7185";
  } else {
    toast.style.borderColor = "rgba(16, 185, 129, 0.4)";
    toastIcon.className = "fa-solid fa-circle-check text-green";
    toastIcon.style.color = "#34d399";
  }
  toast.classList.remove("hidden");
  setTimeout(() => {
    toast.classList.add("hidden");
  }, 4000);
}

function showLoader(title, message, isConsensus = false, txHash = null) {
  loaderTitle.textContent = title;
  loaderMessage.textContent = message;
  
  if (isConsensus) {
    loaderConsensusBadge.classList.remove("hidden");
  } else {
    loaderConsensusBadge.classList.add("hidden");
  }
  
  if (txHash) {
    loaderTxHash.textContent = txHash;
    loaderTxDetails.classList.remove("hidden");
  } else {
    loaderTxDetails.classList.add("hidden");
  }
  
  globalLoader.classList.remove("hidden");
}

function hideLoader() {
  globalLoader.classList.add("hidden");
}

// ==========================================================================
// 4. Tab Routing & Views
// ==========================================================================

tabButtons.forEach(btn => {
  btn.addEventListener("click", () => {
    tabButtons.forEach(t => t.classList.remove("active"));
    tabContents.forEach(c => c.classList.remove("active"));
    
    btn.classList.add("active");
    const targetId = btn.getAttribute("data-tab");
    document.getElementById(targetId).classList.add("active");
  });
});

// ==========================================================================
// 5. Settings Configuration & Connection
// ==========================================================================

function loadSettings() {
  const currentAddress = getContractAddress();
  contractAddressInput.value = currentAddress;
  statWalletAddress.textContent = formatAddress(activeAddress);
  statWalletAddress.title = activeAddress;
  
  if (currentAddress) {
    refreshStats();
  } else {
    statTotalDeals.textContent = "Connect IC";
  }
}

async function refreshStats() {
  const currentAddress = getContractAddress();
  if (!currentAddress || currentAddress === "0x...") return;
  try {
    const total = await getDealCount();
    statTotalDeals.textContent = total.toString();
  } catch (error) {
    console.error("Error reading total deals from contract:", error);
    statTotalDeals.textContent = "Error";
  }
}

toggleSettingsBtn.addEventListener("click", () => {
  contractAddressInput.value = getContractAddress();
  settingsDrawer.classList.remove("hidden");
});

closeSettingsBtn.addEventListener("click", () => {
  settingsDrawer.classList.add("hidden");
});

saveSettingsBtn.addEventListener("click", () => {
  const newAddr = contractAddressInput.value.trim();
  if (newAddr && !newAddr.startsWith("0x")) {
    showToast("Invalid address format. Address must start with 0x.", true);
    return;
  }
  setContractAddress(newAddr);
  showToast("Contract address updated successfully!");
  settingsDrawer.classList.add("hidden");
  loadSettings();
});

// ==========================================================================
// 6. Contract Core Actions
// ==========================================================================

// --- Action: Create Listing ---
createListingForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const desc = document.getElementById("listing-desc").value.trim();
  const url = document.getElementById("listing-url").value.trim();
  
  showLoader("Creating Listing", "Broadcasting transaction to GenLayer StudioNet...");
  
  try {
    const receipt = await createListing(desc, url);
    const totalDeals = await getDealCount();
    const newDealId = totalDeals > 0n ? (totalDeals - 1n).toString() : "0";
    
    hideLoader();
    showToast(`Listing successfully created! Deal ID: ${newDealId}`);
    createListingForm.reset();
    
    // Automatically query and display the new deal
    lookupDealId.value = newDealId;
    loadDealDetails(newDealId);
    
    // Go to lookup tab
    document.getElementById("tab-dashboard").click();
    refreshStats();
  } catch (error) {
    hideLoader();
    showToast(`Error creating listing: ${error.message || error}`, true);
  }
});

// --- Action: Fund Escrow ---
fundDealForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const dealId = document.getElementById("fund-deal-id").value.trim();
  const amountGen = document.getElementById("fund-amount").value.trim();
  
  showLoader("Locking Escrow Funds", `Sending ${amountGen} GEN to deal #${dealId}...`);
  
  try {
    const amountWei = genToWei(amountGen);
    const receipt = await fundDeal(dealId, amountWei.toString());
    
    hideLoader();
    showToast(`Escrow successfully funded for Deal #${dealId}!`);
    fundDealForm.reset();
    
    // View updated deal
    lookupDealId.value = dealId;
    loadDealDetails(dealId);
    document.getElementById("tab-dashboard").click();
  } catch (error) {
    hideLoader();
    showToast(`Error funding escrow: ${error.message || error}`, true);
  }
});

// --- Action: File Dispute ---
disputeDealForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const dealId = document.getElementById("dispute-deal-id").value.trim();
  const evidenceUrl = document.getElementById("dispute-url").value.trim();
  
  showLoader("Filing On-Chain Dispute", `Uploading evidence URL for Deal #${dealId}...`);
  
  try {
    const receipt = await openDispute(dealId, evidenceUrl);
    
    hideLoader();
    showToast(`Dispute filed for Deal #${dealId}!`);
    disputeDealForm.reset();
    
    // View updated deal
    lookupDealId.value = dealId;
    loadDealDetails(dealId);
    document.getElementById("tab-dashboard").click();
  } catch (error) {
    hideLoader();
    showToast(`Error filing dispute: ${error.message || error}`, true);
  }
});

// ==========================================================================
// 7. Deal Query & State Renderer
// ==========================================================================

dealLookupForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const dealId = lookupDealId.value.trim();
  loadDealDetails(dealId);
});

async function loadDealDetails(dealId) {
  showLoader("Retrieving Deal State", `Querying contract storage for Deal #${dealId}...`);
  
  try {
    const deal = await getDeal(dealId);
    hideLoader();
    
    if (!deal || !deal.status || deal.status === "NONE") {
      showToast(`Deal #${dealId} does not exist in storage!`, true);
      dealResultContainer.classList.add("hidden");
      return;
    }
    
    renderDealCard(deal);
  } catch (error) {
    hideLoader();
    showToast(`Query failed: ${error.message || error}`, true);
    dealResultContainer.classList.add("hidden");
  }
}

function renderDealCard(deal) {
  // 1. Text Details
  dealDisplayId.textContent = `#${deal.deal_id}`;
  dealDisplayDescription.textContent = deal.description || "No description provided.";
  dealDisplaySeller.textContent = deal.seller || "--";
  dealDisplaySeller.title = deal.seller;
  dealDisplayBuyer.textContent = deal.buyer || "--";
  dealDisplayBuyer.title = deal.buyer;
  
  // 2. Status Badge
  dealStatusBadge.textContent = deal.status;
  dealStatusBadge.className = `status-chip status-${deal.status.toLowerCase()}`;
  
  // 3. Escrow Amount
  const amountGen = weiToGen(deal.amount || "0");
  dealDisplayAmount.textContent = `${amountGen} GEN`;
  
  // 4. Image Previews & Links
  // Listing URL
  if (deal.listing_url) {
    dealDisplayListingLink.href = deal.listing_url;
    dealDisplayListingLink.textContent = deal.listing_url;
    dealDisplayListingImg.src = deal.listing_url;
    dealDisplayListingImg.classList.remove("hidden");
  } else {
    dealDisplayListingLink.href = "#";
    dealDisplayListingLink.textContent = "None";
    dealDisplayListingImg.src = "";
    dealDisplayListingImg.classList.add("hidden");
  }
  
  // Evidence URL
  if (deal.evidence_url) {
    evidenceImageColumn.style.display = "block";
    dealDisplayEvidenceLink.href = deal.evidence_url;
    dealDisplayEvidenceLink.textContent = deal.evidence_url;
    dealDisplayEvidenceImg.src = deal.evidence_url;
    dealDisplayEvidenceImg.classList.remove("hidden");
  } else {
    evidenceImageColumn.style.display = "none";
    dealDisplayEvidenceLink.href = "#";
    dealDisplayEvidenceLink.textContent = "";
    dealDisplayEvidenceImg.src = "";
    dealDisplayEvidenceImg.classList.add("hidden");
  }
  
  // 5. Render Verdict Block (If state is RESOLVED)
  if (deal.status === "RESOLVED" && deal.verdict) {
    try {
      const verdict = JSON.parse(deal.verdict);
      
      if (verdict.as_described) {
        verdictAsDescribedBadge.className = "verdict-chip text-green";
        verdictAsDescribedBadge.innerHTML = '<i class="fa-solid fa-check"></i> Item As Described';
      } else {
        verdictAsDescribedBadge.className = "verdict-chip text-rose";
        verdictAsDescribedBadge.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Discrepancy Found';
      }
      
      const refundPct = parseInt(deal.refund_pct || "0", 10);
      const sellerSharePct = 100 - refundPct;
      
      verdictSellerShare.textContent = `${sellerSharePct}%`;
      verdictBuyerRefund.textContent = `${refundPct}%`;
      verdictRefundBar.style.width = `${refundPct}%`;
      verdictDisplayReasoning.textContent = verdict.reasoning || "No detailed reasoning provided by the AI arbitrator.";
      
      verdictBlock.classList.remove("hidden");
    } catch (e) {
      console.error("Failed to parse verdict JSON:", e);
      verdictBlock.classList.add("hidden");
    }
  } else {
    verdictBlock.classList.add("hidden");
  }
  
  // 6. Build Contextual Actions
  buildActionPanel(deal);
  
  // Reveal Card
  dealResultContainer.classList.remove("hidden");
}

// ==========================================================================
// 8. Contextual Action Panel Builder
// ==========================================================================

function buildActionPanel(deal) {
  dealActionsWrapper.innerHTML = "";
  
  const isSeller = activeAddress.toLowerCase() === deal.seller?.toLowerCase();
  const isBuyer = activeAddress.toLowerCase() === deal.buyer?.toLowerCase();
  
  let buttonsCreated = 0;
  
  // Action A: Seller Mark Shipped
  if (deal.status === "FUNDED" && isSeller) {
    const shipBtn = document.createElement("button");
    shipBtn.className = "btn btn-primary";
    shipBtn.innerHTML = '<i class="fa-solid fa-truck-fast"></i> Mark Shipped';
    shipBtn.addEventListener("click", () => handleShippedAction(deal.deal_id));
    dealActionsWrapper.appendChild(shipBtn);
    buttonsCreated++;
  }
  
  // Action B: Buyer Confirm Received (Happy Path)
  if (deal.status === "SHIPPED" && isBuyer) {
    const confirmBtn = document.createElement("button");
    confirmBtn.className = "btn btn-primary";
    confirmBtn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Confirm Received';
    confirmBtn.addEventListener("click", () => handleConfirmAction(deal.deal_id));
    dealActionsWrapper.appendChild(confirmBtn);
    
    const disputeShortcutBtn = document.createElement("button");
    disputeShortcutBtn.className = "btn btn-danger";
    disputeShortcutBtn.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> File Dispute';
    disputeShortcutBtn.addEventListener("click", () => {
      document.getElementById("dispute-deal-id").value = deal.deal_id;
      document.getElementById("tab-buy").click();
    });
    dealActionsWrapper.appendChild(disputeShortcutBtn);
    buttonsCreated++;
  }
  
  // Action C: Resolve Dispute (Permissionless!)
  if (deal.status === "DISPUTED") {
    const resolveBtn = document.createElement("button");
    resolveBtn.className = "btn btn-primary";
    resolveBtn.style.background = "linear-gradient(135deg, #8b5cf6, #ec4899)";
    resolveBtn.style.boxShadow = "0 0 20px rgba(139, 92, 246, 0.4)";
    resolveBtn.innerHTML = '<i class="fa-solid fa-robot"></i> Run AI Arbitration';
    resolveBtn.addEventListener("click", () => handleResolveAction(deal.deal_id));
    dealActionsWrapper.appendChild(resolveBtn);
    buttonsCreated++;
  }
  
  // Show/Hide action panel depending on actions availability
  if (buttonsCreated > 0) {
    dealActionPanel.classList.remove("hidden");
  } else {
    dealActionPanel.classList.add("hidden");
  }
}

// --- Trigger Handlers ---

async function handleShippedAction(dealId) {
  showLoader("Updating Escrow Status", `Marking Deal #${dealId} as Shipped on-chain...`);
  try {
    await markShipped(dealId);
    hideLoader();
    showToast(`Deal #${dealId} successfully marked as shipped!`);
    loadDealDetails(dealId);
  } catch (error) {
    hideLoader();
    showToast(`Error updating shipment status: ${error.message || error}`, true);
  }
}

async function handleConfirmAction(dealId) {
  showLoader("Finalizing Escrow Payout", `Releasing full funds to Seller for Deal #${dealId}...`);
  try {
    await confirmReceived(dealId);
    hideLoader();
    showToast(`Deal #${dealId} finalized successfully! Escrow released.`);
    loadDealDetails(dealId);
  } catch (error) {
    hideLoader();
    showToast(`Error finalizing deal: ${error.message || error}`, true);
  }
}

async function handleResolveAction(dealId) {
  showLoader(
    "AI Arbitration in Progress", 
    "Taking screenshots of listing and physical item, executing subjective jury LLM, and reaching consensus...",
    true
  );
  try {
    await resolveDispute(dealId);
    hideLoader();
    showToast(`Escrow dispute resolved successfully for Deal #${dealId}!`);
    loadDealDetails(dealId);
  } catch (error) {
    hideLoader();
    showToast(`Arbitration failed: ${error.message || error}`, true);
  }
}

// ==========================================================================
// 9. Startup Initialization
// ==========================================================================

window.addEventListener("load", () => {
  loadSettings();
});
