# TrueDeal — GenLayer Intelligent Escrow & AI Arbitration Marketplace

TrueDeal is a trustless, AI-powered e-commerce marketplace escrow application built on **GenLayer**. When a buyer and seller transact physical goods, the funds are locked in the `true_deal` intelligent contract. If they disagree on whether the received physical item matches its listing, the contract itself subjectively resolves the dispute on-chain using:

1. **Dual Web Screenshots:** Renders screenshots of the original e-commerce listing and the buyer's physical photo of the received item using `gl.nondet.web.render(url, mode="screenshot")`.
2. **Subjective AI Arbitration:** Feeds both screenshots + the seller's written description into an LLM via `gl.nondet.exec_prompt(prompt, images=[...], response_format="json")`.
3. **Consensus Verdict:** The LLM returns a structured JSON verdict (whether it was as-described, a refund percentage from 0-100%, and detailed reasoning). The consensus nodes validate and agree on the verdict, executing the split on-chain automatically.

This resolves a major limitation of standard blockchains (like Ethereum) by bringing subjective web-rendering and LLM decision-making inside a trustless smart contract.

---

## 🛠️ Tech Stack
*   **Smart Contracts:** GenLayer Python Contract SDK (v0.2.16)
*   **Frontend client:** Vite + Vanilla JavaScript (ESM)
*   **Web3 SDK:** `genlayer-js`
*   **Design System:** CSS Glassmorphism + Responsive Slate-Dark layout

---

## 📂 Project Structure
```
/Users/peter/AI/TrueDeal
├── contracts/
│   ├── storage_test.py        # Sanity check contract (deploy first)
│   └── true_deal.py           # Core intelligent escrow contract
├── frontend/
│   ├── index.html             # Premium semantic interface
│   ├── package.json           # Dev scripts & dependencies
│   ├── vite.config.js         # Development server configurations
│   └── src/
│       ├── main.js            # Frontend logic and DOM bindings
│       ├── genlayer.js        # SDK client and contract functions
│       └── styles.css         # Glassmorphic, modern CSS styles
├── DEPLOYMENT_RULES.md        # Reference document for GenLayer rules (R1-R12)
└── README.md                  # Developer manual and guides (This file)
```

---

## 🏛️ State Machine Diagram

```
[CREATED] --(Buyer funds deal)--> [FUNDED] --(Seller ships)--> [SHIPPED]
                                                                  │
                ┌─────────────────────────────────────────────────┴──────────────────┐
                ▼                                                                    ▼
        (Buyer accepts)                                                    (Buyer disputes)
                │                                                                    │
                ▼                                                                    ▼
           [COMPLETED]                                                           [DISPUTED]
         (Seller: 100%)                                                              │
                                                                                     ▼
                                                                           (Trigger Arbitration)
                                                                                     │
                                                                                     ▼
                                                                                [RESOLVED]
                                                                           (Split per AI Verdict)
```

---

## ⚙️ Deployment & E2E Test Instructions

### Step 1: Sanity Check Deploy (`storage_test.py`)
1. Open the **GenLayer Studio** at `https://studio.genlayer.com/run-debug`.
2. Navigate to **Settings** -> Click **Reset Storage** -> Click **Confirm**. This ensures a clean state.
3. Perform a **Hard Refresh** on your browser (`Cmd + Shift + R` or `Ctrl + F5`).
4. Copy the code in [contracts/storage_test.py](file:///Users/peter/AI/TrueDeal/contracts/storage_test.py) and paste it into the editor in Studio.
5. Click **Deploy**. Once successfully processed, click the transaction in the sidebar and verify that the status reports **`Result: SUCCESS`**.
6. Execute the `bump` and `set_note` write methods, and verify that the counter increases and notes are read correctly via the views.

### Step 2: Escrow Contract Deploy (`true_deal.py`)
1. Copy the code in [contracts/true_deal.py](file:///Users/peter/AI/TrueDeal/contracts/true_deal.py) and paste it into the Studio.
2. Click **Deploy**. Verify that the transaction reports **`Result: SUCCESS`**.
3. **Copy the deployed contract address** (e.g. `0x...`) from the deployment log.

### Step 3: Run the Frontend App
1. Open your terminal in the `frontend` folder:
   ```bash
   cd /Users/peter/AI/TrueDeal/frontend
   ```
2. Install the dependencies:
   ```bash
   npm install
   ```
3. Launch the local dev server:
   ```bash
   npm run dev
   ```
4. Open the browser at `http://localhost:3000`.

---

## 💻 Manual E2E Testing Scenarios

Once the frontend is running:
1. **Connect Contract:** Click the **Gear icon (⚙️)** in the top right, paste your copied `0x...` contract address, and click **Save & Connect**.
2. **List an Item (Seller):**
   *   Switch to the **Seller Hub** tab.
   *   Input Description: `Sealed Sony WH-1000XM5, black, brand new condition`.
   *   Input Listing URL: An image or shop page, e.g., `https://picsum.photos/id/26/600/400` (any accessible URL).
   *   Click **Create Listing**. Note the returned Deal ID (starts at `#0`).
3. **Lock Escrow Funds (Buyer):**
   *   Switch to the **Buyer Portal** tab.
   *   Enter Deal ID `0`, amount `5` GEN.
   *   Click **Deposit & Lock Funds**.
4. **Mark as Shipped (Seller):**
   *   Look up Deal ID `0` in **Escrow Lookup**.
   *   Since the active simulation account is both buyer/seller, you will see a contextual action button: **Mark Shipped**. Click it.
5. **Simulate a Dispute (Buyer):**
   *   Look up Deal ID `0`. It is now in `SHIPPED` status.
   *   You have two choices: click **Confirm Received** (releases 100% to seller) or file a dispute.
   *   To test AI Arbitration, go to **Buyer Portal** -> **Buyer Incident / Dispute** card.
   *   Input Deal ID `0`, and a completely different image URL for the received item, e.g. `https://picsum.photos/id/20/600/400` (which is different from the original photo).
   *   Click **File Dispute**.
6. **Trigger AI Arbitration (Permissionless):**
   *   Look up Deal ID `0` in **Escrow Lookup**. Status is now **DISPUTED**.
   *   Click the purple/pink gradient button **Run AI Arbitration**.
   *   Wait while the loader displays **"AI Jury Reaching Consensus..."** (the nodes render both links, feed them to the LLM, and execute consensus validation).
   *   Once completed, the status updates to **RESOLVED**. Scroll down to see the parsed **On-Chain AI Arbitration Verdict** detailing the item description, color/condition analysis, exact refund percentage, and the on-chain payout splits!
