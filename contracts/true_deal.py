# v0.2.16
# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }
from genlayer import *
import json


class Contract(gl.Contract):
    # ---- scalar storage ----
    owner: Address
    platform_fee_bps: u256          # 250 = 2.5%
    next_deal_id: u256

    # ---- per-deal storage (parallel TreeMaps keyed by str deal_id) ----
    seller_of: TreeMap[str, Address]
    buyer_of: TreeMap[str, Address]
    amount_of: TreeMap[str, u256]
    description_of: TreeMap[str, str]
    listing_url_of: TreeMap[str, str]
    evidence_url_of: TreeMap[str, str]
    status_of: TreeMap[str, str]
    verdict_of: TreeMap[str, str]
    refund_pct_of: TreeMap[str, u256]

    def __init__(self):
        # R2: only scalars here, never touch TreeMaps
        self.owner = gl.message.sender_address
        self.platform_fee_bps = u256(250)
        self.next_deal_id = u256(0)

    # -------- helper to check key existence robustly in TreeMaps --------
    def _exists_in(self, deal_id: str, treemap) -> bool:
        try:
            return deal_id in treemap
        except Exception:
            try:
                val = treemap[deal_id]
                return val is not None and str(val) != ""
            except Exception:
                return False

    # -------- Seller lists an item --------
    @gl.public.write
    def create_listing(self, description: str, listing_url: str) -> str:
        deal_id = str(self.next_deal_id)
        self.seller_of[deal_id] = gl.message.sender_address
        self.description_of[deal_id] = description
        self.listing_url_of[deal_id] = listing_url
        self.status_of[deal_id] = "CREATED"
        self.refund_pct_of[deal_id] = u256(0)
        self.next_deal_id = self.next_deal_id + u256(1)
        return deal_id

    # -------- Buyer funds the escrow (payable) --------
    @gl.public.write.payable
    def fund_deal(self, deal_id: str) -> None:
        if not self._exists_in(deal_id, self.status_of):
            raise gl.vm.UserError("Unknown deal")
        if self.status_of[deal_id] != "CREATED":
            raise gl.vm.UserError("Deal not open for funding")
        if gl.message.value == u256(0):
            raise gl.vm.UserError("Must send payment")
        self.buyer_of[deal_id] = gl.message.sender_address
        self.amount_of[deal_id] = gl.message.value
        self.status_of[deal_id] = "FUNDED"

    # -------- Seller marks shipped --------
    @gl.public.write
    def mark_shipped(self, deal_id: str) -> None:
        if not self._exists_in(deal_id, self.status_of):
            raise gl.vm.UserError("Unknown deal")
        if gl.message.sender_address != self.seller_of[deal_id]:
            raise gl.vm.UserError("Only seller")
        if self.status_of[deal_id] != "FUNDED":
            raise gl.vm.UserError("Deal not funded")
        self.status_of[deal_id] = "SHIPPED"

    # -------- Happy path: buyer confirms, seller gets paid --------
    @gl.public.write
    def confirm_received(self, deal_id: str) -> None:
        if not self._exists_in(deal_id, self.status_of):
            raise gl.vm.UserError("Unknown deal")
        if gl.message.sender_address != self.buyer_of[deal_id]:
            raise gl.vm.UserError("Only buyer")
        if self.status_of[deal_id] != "SHIPPED":
            raise gl.vm.UserError("Not shipped")
        self._release(deal_id, u256(0))          # 0% refund -> all to seller
        self.status_of[deal_id] = "COMPLETED"

    # -------- Buyer opens a dispute with a photo URL of the received item --------
    @gl.public.write
    def open_dispute(self, deal_id: str, evidence_url: str) -> None:
        if not self._exists_in(deal_id, self.status_of):
            raise gl.vm.UserError("Unknown deal")
        if gl.message.sender_address != self.buyer_of[deal_id]:
            raise gl.vm.UserError("Only buyer")
        if self.status_of[deal_id] != "SHIPPED":
            raise gl.vm.UserError("Not shipped")
        self.evidence_url_of[deal_id] = evidence_url
        self.status_of[deal_id] = "DISPUTED"

    # -------- THE CROWN JEWEL: on-chain AI image arbitration --------
    @gl.public.write
    def resolve_dispute(self, deal_id: str) -> str:
        if not self._exists_in(deal_id, self.status_of):
            raise gl.vm.UserError("Unknown deal")
        if self.status_of[deal_id] != "DISPUTED":
            raise gl.vm.UserError("No active dispute")

        # R8: storage is NOT readable inside nondet blocks -> copy to locals FIRST
        listing_url = self.listing_url_of[deal_id]
        evidence_url = self.evidence_url_of[deal_id]
        description = self.description_of[deal_id]

        def leader_fn():
            listing_img = gl.nondet.web.render(listing_url, mode="screenshot")
            received_img = gl.nondet.web.render(evidence_url, mode="screenshot")
            prompt = f"""You are a neutral, strict e-commerce arbitrator.
Compare the ORIGINAL LISTING with the ITEM THE BUYER ACTUALLY RECEIVED.

SELLER'S WRITTEN DESCRIPTION:
{description}

IMAGE 1 = the original product listing.
IMAGE 2 = the buyer's photo of the item actually received.

Judge model, color, condition, completeness, damage, and authenticity.

Respond with ONLY valid JSON, no extra text:
{{
  "as_described": true or false,
  "refund_pct": <integer 0-100>,
  "reasoning": "one short paragraph"
}}

refund_pct guide:
- matches well -> 0
- minor cosmetic discrepancy -> 10-30
- significant difference / partial defect -> 40-70
- wrong item, broken, counterfeit, or worthless -> 80-100
"""
            # R7 + image analysis: pass both screenshots to the LLM
            return gl.nondet.exec_prompt(
                prompt,
                images=[listing_img, received_img],
                response_format="json",
            )

        def validator_fn(leader_result) -> bool:
            # R10: validate the leader's proposed verdict
            if not isinstance(leader_result, gl.vm.Return):
                return False
            try:
                mine = leader_fn()
                theirs = leader_result.calldata
                if bool(mine["as_described"]) != bool(theirs["as_described"]):
                    return False
                # agree on refund within a 20-point tolerance band
                return abs(int(mine["refund_pct"]) - int(theirs["refund_pct"])) <= 20
            except Exception:
                return False

        verdict = gl.vm.run_nondet_unsafe(leader_fn, validator_fn)  # dict

        refund_pct = u256(int(verdict["refund_pct"]))
        self.refund_pct_of[deal_id] = refund_pct
        self.verdict_of[deal_id] = json.dumps(verdict, sort_keys=True)
        self._release(deal_id, refund_pct)
        self.status_of[deal_id] = "RESOLVED"
        return self.verdict_of[deal_id]

    # -------- internal payout (deterministic) --------
    def _release(self, deal_id: str, refund_pct: u256) -> None:
        amount = self.amount_of[deal_id]
        buyer = self.buyer_of[deal_id]
        seller = self.seller_of[deal_id]

        refund_amount = amount * refund_pct // u256(100)
        seller_gross = amount - refund_amount
        fee = seller_gross * self.platform_fee_bps // u256(10000)
        seller_net = seller_gross - fee

        self._pay(buyer, refund_amount)
        self._pay(seller, seller_net)
        self._pay(self.owner, fee)

    def _pay(self, to: Address, value: u256) -> None:
        if value > u256(0):
            # R11 — Verified Value-Transfer API
            gl.get_contract_at(to).emit_transfer(value=value, on='finalized')

    # -------- views --------
    @gl.public.view
    def get_deal_count(self) -> u256:
        return self.next_deal_id

    @gl.public.view
    def get_status(self, deal_id: str) -> str:
        if not self._exists_in(deal_id, self.status_of):
            return "NONE"
        return self.status_of[deal_id]

    @gl.public.view
    def get_verdict(self, deal_id: str) -> str:
        if not self._exists_in(deal_id, self.verdict_of):
            return ""
        return self.verdict_of[deal_id]

    @gl.public.view
    def get_deal(self, deal_id: str) -> str:
        if not self._exists_in(deal_id, self.status_of):
            return "{}"
        data = {
            "deal_id": deal_id,
            "seller": str(self.seller_of[deal_id]) if self._exists_in(deal_id, self.seller_of) else "",
            "buyer": str(self.buyer_of[deal_id]) if self._exists_in(deal_id, self.buyer_of) else "",
            "amount": str(self.amount_of[deal_id]) if self._exists_in(deal_id, self.amount_of) else "0",
            "description": self.description_of[deal_id] if self._exists_in(deal_id, self.description_of) else "",
            "listing_url": self.listing_url_of[deal_id] if self._exists_in(deal_id, self.listing_url_of) else "",
            "evidence_url": self.evidence_url_of[deal_id] if self._exists_in(deal_id, self.evidence_url_of) else "",
            "status": self.status_of[deal_id],
            "refund_pct": str(self.refund_pct_of[deal_id]) if self._exists_in(deal_id, self.refund_pct_of) else "0",
            "verdict": self.verdict_of[deal_id] if self._exists_in(deal_id, self.verdict_of) else "",
        }
        return json.dumps(data)
