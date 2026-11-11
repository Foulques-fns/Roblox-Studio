import type { NodeSpec } from "@/lib/types";
import { GEN_HEADER } from "@/lib/luau/shared";

export interface ProductSpec {
  key: string;
  name: string;
  description: string;
  price: number; // intended Robux price (for UI display + plan)
  kind: "currency" | "boost" | "consumable";
  payload: Record<string, unknown>; // e.g. { currency="Coins", amount=500 }
}

export interface PassSpec {
  key: string;
  name: string;
  description: string;
  price: number;
  perk: string; // machine-readable perk key handled server-side
}

export interface MonetizationSpec {
  products: ProductSpec[];
  passes: PassSpec[];
}

/** ReplicatedStorage.ShopConfig — pure data consumed by the client shop UI. */
export function shopConfigModule(spec: MonetizationSpec): NodeSpec {
  const lines: string[] = [];
  lines.push(GEN_HEADER);
  lines.push("-- ShopConfig: declarative shop data shared by client UI and server pricing checks.");
  lines.push("-- IMPORTANT: productId/gamePassId are set to 0 until you create the real items");
  lines.push("-- in the Roblox Creator Dashboard and paste the IDs here (or via the AI Studio");
  lines.push("-- Monetization panel). The server never trusts the client for purchases.");
  lines.push("local ShopConfig = {}");
  lines.push("ShopConfig.Products = {");
  for (const p of spec.products) {
    lines.push(
      `\t{ key = "${p.key}", name = "${esc(p.name)}", description = "${esc(p.description)}", price = ${
        p.price
      }, productId = 0, kind = "${p.kind}", payload = { ${payloadLua(p.payload)} } },`,
    );
  }
  lines.push("}");
  lines.push("ShopConfig.Passes = {");
  for (const p of spec.passes) {
    lines.push(
      `\t{ key = "${p.key}", name = "${esc(p.name)}", description = "${esc(p.description)}", price = ${
        p.price
      }, gamePassId = 0, perk = "${p.perk}" },`,
    );
  }
  lines.push("}");
  lines.push("return ShopConfig");
  return { className: "ModuleScript", name: "ShopConfig", source: lines.join("\n") };
}

function esc(s: string): string {
  return s.replace(/"/g, '\\"');
}

function payloadLua(p: Record<string, unknown>): string {
  return Object.entries(p)
    .map(([k, v]) => `${k} = ${typeof v === "string" ? `"${v}"` : v}`)
    .join(", ");
}

/**
 * ServerScriptService.MonetizationServer — real MarketplaceService integration.
 * Reward handlers are registered by the game's main server script via
 * Monetization.registerReward(key, fn).
 */
export const MONETIZATION_SERVER = `${GEN_HEADER}
-- MonetizationServer: secure purchase processing.
-- * Developer Products: MarketplaceService.ProcessReceipt (server-authoritative)
-- * Game Passes: ownership cache via UserOwnsGamePassAsync + purchase-finished hook
-- * All grants happen HERE on the server. Clients only receive UI updates.
local MarketplaceService = game:GetService("MarketplaceService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local ShopConfig = require(ReplicatedStorage:WaitForChild("ShopConfig"))

local Monetization = {}

local productById: {[number]: any} = {}
local productByKey: {[string]: any} = {}
for _, p in ipairs(ShopConfig.Products) do
	productByKey[p.key] = p
	if p.productId and p.productId > 0 then
		productById[p.productId] = p
	end
end

local passById: {[number]: any} = {}
local passByKey: {[string]: any} = {}
for _, p in ipairs(ShopConfig.Passes) do
	passByKey[p.key] = p
	if p.gamePassId and p.gamePassId > 0 then
		passById[p.gamePassId] = p
	end
end

local rewardHandlers: {[string]: (Player, any) -> ()} = {}
local perkHandlers: {[string]: (Player, boolean) -> ()} = {}

function Monetization.registerReward(key: string, fn: (Player, any) -> ())
	rewardHandlers[key] = fn
end

function Monetization.registerPerk(perk: string, fn: (Player, boolean) -> ())
	perkHandlers[perk] = fn
end

function Monetization.productForId(productId: number): any?
	return productById[productId]
end

function Monetization.ownsPass(player: Player, key: string): boolean
	local spec = passByKey[key]
	if not spec then return false end
	if not spec.gamePassId or spec.gamePassId == 0 then return false end
	local ok, owns = pcall(function()
		return MarketplaceService:UserOwnsGamePassAsync(player.UserId, spec.gamePassId)
	end)
	return ok and owns == true
end

-- Developer Product receipt pipeline (server authoritative).
MarketplaceService.ProcessReceipt = function(receiptInfo)
	local player = Players:GetPlayerByUserId(receiptInfo.PlayerId)
	if not player then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	local spec = productById[receiptInfo.ProductId]
	if not spec then
		warn("[Monetization] receipt for unknown product", receiptInfo.ProductId)
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	local handler = rewardHandlers[spec.key]
	if not handler then
		warn("[Monetization] no reward handler for product", spec.key)
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	local ok, err = pcall(handler, player, spec)
	if not ok then
		warn("[Monetization] reward failed:", err)
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	local remotes = ReplicatedStorage:FindFirstChild("Remotes")
	local notify = remotes and remotes:FindFirstChild("Notify")
	if notify and notify:IsA("RemoteEvent") then
		notify:FireClient(player, { title = "Purchase complete", body = "You received: " .. spec.name, tone = "good" })
	end
	return Enum.ProductPurchaseDecision.PurchaseGranted
end

-- Game Pass purchase completion.
MarketplaceService.PromptGamePassPurchaseFinished:Connect(function(player, gamePassId, wasPurchased)
	if not wasPurchased then return end
	local spec = passById[gamePassId]
	if not spec then return end
	local perk = perkHandlers[spec.perk]
	if perk then
		local ok, err = pcall(perk, player, true)
		if not ok then warn("[Monetization] perk apply failed:", err) end
	end
	local remotes = ReplicatedStorage:FindFirstChild("Remotes")
	local notify = remotes and remotes:FindFirstChild("Notify")
	if notify and notify:IsA("RemoteEvent") then
		notify:FireClient(player, { title = "Game Pass activated", body = spec.name .. " is now active!", tone = "good" })
	end
end)

-- Re-apply permanent perks on respawn.
function Monetization.applyPerksOnSpawn(player: Player)
	for _, spec in ipairs(ShopConfig.Passes) do
		if Monetization.ownsPass(player, spec.key) then
			local perk = perkHandlers[spec.perk]
			if perk then
				local ok, err = pcall(perk, player, true)
				if not ok then warn("[Monetization] perk re-apply failed:", err) end
			end
		end
	end
end

return Monetization
`;
