import { GameBuild, BuildInput } from "./types";
import { part, folder, spawn, remote, script, model, pal, frame, hex } from "@/lib/gen/builder";
import { ground, plaza, vegetation, rng, billboardText, road, lampPost } from "@/lib/gen/world";
import { cityDistrict } from "@/lib/gen/city";
import { hudChips, sideRail, shopPanel, settingsPanel, toastArea, loadingGui, panelFrame, uiControllerSource } from "@/lib/gen/ui";
import { GEN_HEADER, REMOTES_MODULE, DATA_SERVICE_MODULE, FORMAT_MODULE, lightingSetupScript } from "@/lib/luau/shared";
import { MONETIZATION_SERVER, shopConfigModule, type MonetizationSpec } from "@/lib/gen/monet";
import type { NodeSpec } from "@/lib/types";

const MONET: MonetizationSpec = {
  products: [
    { key: "Cash500", name: "$500 Cash", description: "Instant $500 injection.", price: 49, kind: "currency", payload: { currency: "Cash", amount: 500 } },
    { key: "Cash2500", name: "$2,500 Cash", description: "Serious cash injection.", price: 159, kind: "currency", payload: { currency: "Cash", amount: 2500 } },
  ],
  passes: [
    { key: "VIP2X", name: "VIP 2x Value", description: "Every drop is worth twice as much, forever.", price: 349, perk: "vipDrops" },
  ],
};

const SLOTS = { small: 3, medium: 5, large: 8 } as const;

/** Purchasable pieces defined relative to kit origin (0,0,0). */
function purch(p: ReturnType<typeof pal>): NodeSpec[] {
  return [
    model("P_LaserWall", [
      part({ name: "WallA", pos: [0, 3, -18], size: [38, 6, 1], color: p.primary, material: "Neon", transparency: 0.3 }),
      part({ name: "WallB", pos: [-19, 3, 0], size: [1, 6, 36], color: p.primary, material: "Neon", transparency: 0.3 }),
    ]),
    model("P_Dropper2", [
      part({ name: "Body", pos: [-8, 3.4, 8], size: [6, 5, 6], color: "4D5664", material: "Metal" }),
      part({ name: "Nozzle", pos: [-8, 1.4, 8], size: [2, 1.2, 2], color: "FFD54A", material: "Neon", attr: { Interval: 2.4, Value: 12 } }),
    ]),
    model("P_Upgrader", [
      part({ name: "Beam", pos: [2, 2.4, 0], size: [1.6, 4.8, 10], color: "66D1FF", material: "Neon", transparency: 0.4, canCollide: false, castShadow: false, attr: { Mult: 2 } }),
      part({ name: "FrameT", pos: [2, 5.2, 0], size: [2.4, 0.8, 11], color: "3A3F4A", material: "Metal" }),
    ]),
    model("P_Roof", [
      part({ name: "Roof", pos: [0, 12.5, 0], size: [40, 1, 40], color: p.roof, material: "Slate" }),
      part({ name: "Pillar1", pos: [-18, 6.4, -18], size: [1.4, 13, 1.4], color: "3A3F4A", material: "Metal" }),
      part({ name: "Pillar2", pos: [18, 6.4, -18], size: [1.4, 13, 1.4], color: "3A3F4A", material: "Metal" }),
      part({ name: "Pillar3", pos: [-18, 6.4, 18], size: [1.4, 13, 1.4], color: "3A3F4A", material: "Metal" }),
      part({ name: "Pillar4", pos: [18, 6.4, 18], size: [1.4, 13, 1.4], color: "3A3F4A", material: "Metal" }),
    ]),
    model("P_Lights", [
      part({ name: "Body", pos: [-14, 9, -14], size: [0.5, 18, 0.5], color: "3A3F4A", material: "Metal" }),
      part({ name: "Bulb", pos: [-14, 18.4, -14], size: [2, 1.4, 2], color: "FFE9B8", material: "Neon", light: { brightness: 2.4, range: 26, color: "FFDFA0" } }),
      part({ name: "Bulb2Post", pos: [14, 9, 14], size: [0.5, 18, 0.5], color: "3A3F4A", material: "Metal" }),
      part({ name: "Bulb2", pos: [14, 18.4, 14], size: [2, 1.4, 2], color: "FFE9B8", material: "Neon", light: { brightness: 2.4, range: 26, color: "FFDFA0" } }),
    ]),
  ];
}

const BUTTONS: { key: string; label: string; price: number }[] = [
  { key: "P_Lights", label: "Lights", price: 200 },
  { key: "P_LaserWall", label: "Laser Walls", price: 350 },
  { key: "P_Dropper2", label: "Dropper 2", price: 600 },
  { key: "P_Upgrader", label: "2x Upgrader", price: 900 },
  { key: "P_Roof", label: "Mega Roof", price: 1400 },
];

export function buildTycoon({ intent, seed }: BuildInput): GameBuild {
  const p = pal(intent.style);
  const rand = rng(seed + ":tycoon");
  const slots = SLOTS[intent.scale];

  // TycoonKit template (positions relative to kit origin; cloned & pivoted)
  const kit = {
    className: "Model",
    name: "TycoonKit",
    props: {},
    children: [
      part({ name: "Plate", pos: [0, 0.4, 0], size: [44, 0.8, 44], color: p.secondary, material: "Concrete" }),
      part({ name: "PlateTrim", pos: [0, 0.95, 0], size: [45, 0.3, 45], color: p.primary, material: "SmoothPlastic", canCollide: false, castShadow: false }),
      // starter dropper
      part({ name: "Dropper", pos: [-8, 3.4, -8], size: [6, 5, 6], color: "3A3F4A", material: "Metal" }),
      part({ name: "DropperNozzle", pos: [-8, 1.6, -8], size: [2, 1.2, 2], color: "FFD54A", material: "Neon", canCollide: false, attr: { Interval: 2.0, Value: 8 } }),
      // conveyor visuals
      part({ name: "Conv1", pos: [-4, 1.1, -4], size: [10, 0.5, 10], color: "22262F", material: "DiamondPlate" }),
      part({ name: "Conv2", pos: [6, 1.1, -4], size: [10, 0.5, 10], color: "22262F", material: "DiamondPlate" }),
      part({ name: "Conv3", pos: [12, 1.1, 2], size: [10, 0.5, 10], color: "22262F", material: "DiamondPlate", rot: [0, 90, 0] }),
      // collector
      part({ name: "Collector", pos: [14, 1.6, 8], size: [6, 2.4, 6], color: "39D98A", material: "Neon" }),
      // purchase buttons
      ...BUTTONS.map((b, i) =>
        part({
          name: "Button_" + b.key,
          pos: [-16 + (i % 3) * 8, 1.1, 14 + Math.floor(i / 3) * 8],
          size: [5, 1.4, 5],
          color: "39D98A",
          material: "SmoothPlastic",
          children: [billboardText(`${b.label} — $${b.price}`, "39FF8A")],
          attr: { Price: b.price, Builds: b.key },
        }),
      ),
      folder("Purchasables", purch(p)),
    ],
  } as unknown as NodeSpec;

  // Workspace: central plaza + slots grid with claim pads
  const slotAnchors: NodeSpec[] = [];
  for (let i = 0; i < slots; i++) {
    const ang = (i / slots) * Math.PI * 2;
    const x = Math.cos(ang) * 95;
    const zc = Math.sin(ang) * 95;
    slotAnchors.push(folder("Slot" + (i + 1), [
      part({ name: "Anchor", pos: [x, 0.4, zc], size: [46, 0.8, 46], color: p.path, material: "Concrete", transparency: 0, castShadow: false }),
      part({
        name: "ClaimPad", pos: [x, 1.2, zc], size: [10, 1.6, 10], color: "FFC24F", material: "Neon", shape: "Cylinder",
        children: [billboardText("CLAIM BASE", "FFC24F")],
      }),
    ]));
  }

  const tycoonService = `${GEN_HEADER}
-- TycoonService: base claiming, purchase buttons, drop economy. Server authoritative.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerScriptService = game:GetService("ServerScriptService")
local ServerStorage = game:GetService("ServerStorage")
local TweenService = game:GetService("TweenService")

local Remotes = require(ReplicatedStorage.Modules.RemoteService)
local DataService = require(ServerScriptService.Modules.DataService)
local Monetization = require(ServerScriptService.MonetizationServer)
local Format = require(ReplicatedStorage.Modules.Format)

local kitTemplate = ServerStorage:WaitForChild("TycoonKit")
local bases = workspace:WaitForChild("Bases")

local profile = DataService.store("TycoonProfile", { earned = 0 })
local cash: {[Player]: number} = {}
local owned: {[Player]: {slot: Instance, kit: Model, drops: number}} = {}
local slotOwner: {[Instance]: Player} = {}

local function payoutsMult(player: Player): number
	return Monetization.ownsPass(player, "VIP2X") and 2 or 1
end

local function pushStats(player: Player)
	Remotes.fireClient(player, "UpdateStats", {
		Cash = "$" .. Format.commas(cash[player] or 0),
		Drops = owned[player] and owned[player].drops or 0,
	})
end

local function setCash(player: Player, v: number)
	cash[player] = v
	local ls = player:FindFirstChild("leaderstats")
	local stat = ls and ls:FindFirstChild("Cash")
	if stat and stat:IsA("IntValue") then stat.Value = math.floor(v) end
	pushStats(player)
end

-- Drop loop for an owned base: tweened drops (deterministic, no physics flakiness).
local function runDrops(player: Player, slot: Instance, kit: Model)
	task.spawn(function()
		while owned[player] and owned[player].kit == kit do
			for _, d in ipairs(kit:GetDescendants()) do
				if d:IsA("BasePart") and d.Name:find("Nozzle") then
					local interval = d:GetAttribute("Interval") or 2
					local value = d:GetAttribute("Value") or 5
					task.spawn(function()
						local drop = Instance.new("Part")
						drop.Name = "Drop"
						drop.Shape = Enum.PartType.Ball
						drop.Size = Vector3.new(1.6, 1.6, 1.6)
						drop.Material = Enum.Material.Neon
						drop.Color = Color3.fromRGB(255, 213, 74)
						drop.Anchored = true
						drop.CanCollide = false
						drop.CFrame = d.CFrame + Vector3.new(0, -1.2, 0)
						drop.Parent = kit
						local collector = kit:FindFirstChild("Collector") :: BasePart
						if collector then
							local target = collector.CFrame + Vector3.new(0, 1.5, 0)
							local tw = TweenService:Create(drop, TweenInfo.new(2.4, Enum.EasingStyle.Linear), {CFrame = target})
							tw:Play()
							tw.Completed:Connect(function()
								drop:Destroy()
								if owned[player] and owned[player].kit == kit then
									local data = profile.get(player)
									local amount = math.floor(value * payoutsMult(player))
									setCash(player, (cash[player] or 0) + amount)
									if data then data.earned += amount end
									owned[player].drops += 1
									pushStats(player)
								end
							end)
						else
							drop:Destroy()
						end
					end)
					task.wait(interval)
				end
			end
			task.wait(0.5)
		end
	end)
end

-- Claim pads
for _, slot in ipairs(bases:GetChildren()) do
	local pad = slot:FindFirstChild("ClaimPad")
	if pad and pad:IsA("BasePart") then
		local debounce = false
		pad.Touched:Connect(function(hit)
			local char = hit:FindFirstAncestorOfClass("Model")
			local player = char and Players:GetPlayerFromCharacter(char)
			if not player or debounce then return end
			if owned[player] or slotOwner[slot] then return end
			debounce = true
			task.delay(1, function() debounce = false end)
			slotOwner[slot] = player
			local kit = kitTemplate:Clone()
			kit.PrimaryPart = kit:FindFirstChild("Plate") :: BasePart
			local anchor = slot:FindFirstChild("Anchor") :: BasePart
			kit.Parent = slot
			kit:PivotTo(anchor.CFrame)
			pad.Transparency = 1
			pad.CanCollide = false
			local lbl = pad:FindFirstChild("LabelGui", true)
			if lbl then lbl:Destroy() end
			owned[player] = { slot = slot, kit = kit, drops = 0 }
			Remotes.fireClient(player, "Notify", { title = "Base claimed!", body = "Your dropper is running. Buy upgrades on the green pads.", tone = "good" })
			runDrops(player, slot, kit)
		end)
	end
end

-- Purchase buttons (polled — buttons live inside cloned kits)
task.spawn(function()
	while true do
		task.wait(0.3)
		for player, o in pairs(owned) do
			if not player.Parent then owned[player] = nil
			else
				for _, btn in ipairs(o.kit:GetDescendants()) do
					if btn:IsA("BasePart") and btn.Name:sub(1, 7) == "Button_" and btn.Transparency < 1 then
						local price = btn:GetAttribute("Price") or 0
						local builds = btn:GetAttribute("Builds") or ""
						local char = player.Character
						local root = char and char:FindFirstChild("HumanoidRootPart")
						if root and (root.Position - btn.Position).Magnitude < 6.5 then
							if builds ~= "" and (cash[player] or 0) >= price then
								local template = o.kit:FindFirstChild("Purchasables") and o.kit.Purchasables:FindFirstChild(builds)
								if template then
									setCash(player, cash[player] - price)
									local piece = template:Clone()
									piece.Parent = o.kit
									btn.Transparency = 1
									btn.CanCollide = false
									local lbl = btn:FindFirstChild("LabelGui", true)
									if lbl then lbl:Destroy() end
									Remotes.fireClient(player, "Notify", { title = "Purchased!", body = builds:gsub("P_", ""):gsub("%u", function(c) return " " .. c end):sub(2) .. " installed.", tone = "good" })
								end
							end
						end
					end
				end
			end
		end
	end
end)

Players.PlayerAdded:Connect(function(player)
	profile.load(player)
	cash[player] = 0
	local ls = Instance.new("Folder") ls.Name = "leaderstats"
	local c = Instance.new("IntValue") c.Name = "Cash" c.Value = 0 c.Parent = ls
	ls.Parent = player
	pushStats(player)
	player.CharacterAdded:Connect(function() Monetization.applyPerksOnSpawn(player) end)
end)

Players.PlayerRemoving:Connect(function(player)
	local o = owned[player]
	if o then
		slotOwner[o.slot] = nil
		o.kit:Destroy()
		local pad = o.slot:FindFirstChild("ClaimPad")
		if pad and pad:IsA("BasePart") then pad.Transparency = 0 pad.CanCollide = true end
		owned[player] = nil
	end
end)

Monetization.registerReward("Cash500", function(player)
	setCash(player, (cash[player] or 0) + 500); return true
end)
Monetization.registerReward("Cash2500", function(player)
	setCash(player, (cash[player] or 0) + 2500); return true
end)
Monetization.registerPerk("vipDrops", function() end) -- applied in payoutsMult

DataService.bindGlobal(true)
print("[TycoonService] online")
`;

  // ----- UI -----
  const chips = hudChips(p, [
    { key: "Cash", label: "Cash", color: "39D98A" },
    { key: "Drops", label: "Drops", color: "FFD54A" },
  ]);
  const rail = sideRail(p, [
    { action: "Open_Shop", text: "SHOP", color: p.uiAccent },
    { action: "Open_HowTo", text: "HELP", color: "66D1FF" },
    { action: "Open_Settings", text: "SET", color: "9AA3B8" },
  ]);
  const howTo = panelFrame(p, "HowTo", "HOW TO PLAY", [460, 230], [{
    className: "TextLabel", name: "Body",
    props: {
      posUDim2: [0, 20, 0, 14], sizeUDim2: [1, -40, 1, -28],
      text: "Claim a base to start earning.\n\n- Drops ride the conveyor into the collector\n- Green pads buy upgrades with your cash\n- The 2x Upgrader beam doubles drop value\n- VIP doubles every payout, permanently",
      textColor: "C9D2E6", textSize: 16, textX: "Left", textY: "Top", wrapped: true, bgTransparency: 1, font: "SourceSans",
    },
  }]);

  const guiTree: NodeSpec = {
    className: "ScreenGui", name: "AIGame",
    props: { resetOnSpawn: false, displayOrder: 0, ignoreInset: true, zBehavior: 1, enabled: true },
    children: [chips, rail, shopPanel(p, MONET), settingsPanel(p), howTo, toastArea(p)],
  };

  const uiSource = uiControllerSource({
    guiName: "AIGame",
    hooks: `onStats = function(stats) end
onButton = function(name) end`,
  });

  return {
    workspace: [
      folder("Environment", [
        ground(p, 0, 0, 520),
        vegetation(p, 0, 0, 130, 230, 55, rand, "oak"),
        plaza(p, 0, 0, 22, rand),
        road(p, { from: [0, 0, 0], to: [95, 0, 0], width: 10 }),
        road(p, { from: [0, 0, 0], to: [-95, 0, 0], width: 10 }),
        road(p, { from: [0, 0, 0], to: [0, 0, 95], width: 10 }),
        road(p, { from: [0, 0, 0], to: [0, 0, -95], width: 10 }),
        lampPost(p, 16, 16), lampPost(p, -16, 16), lampPost(p, 16, -16), lampPost(p, -16, -16),
        cityDistrict(p, 0, -235, rand, { blocks: 5 }),
      ]),
      spawn("SpawnLocation", { pos: [0, 0.75, 14], size: [8, 1.5, 8], color: "9AF2A0", material: "Neon", neutral: true }),
      folder("Bases", slotAnchors),
    ],
    replicated: [
      folder("Modules", [
        { className: "ModuleScript", name: "RemoteService", source: REMOTES_MODULE },
        { className: "ModuleScript", name: "Format", source: FORMAT_MODULE },
      ]),
      folder("Remotes", [
        remote("RemoteEvent", "UpdateStats"),
        remote("RemoteEvent", "Notify"),
        remote("RemoteEvent", "ShowResult"),
      ]),
      shopConfigModule(MONET),
    ],
    server: [
      folder("Modules", [
        { className: "ModuleScript", name: "DataService", source: DATA_SERVICE_MODULE },
      ]),
      { className: "ModuleScript", name: "MonetizationServer", source: MONETIZATION_SERVER },
      script("Script", "TycoonService", tycoonService),
      script("Script", "LightingSetup", lightingSetupScript(p.atmosphere)),
      script("Script", "Main", `${GEN_HEADER}print("[Main] Tycoon servers up")`),
    ],
    serverStorage: [kit],
    starterPlayer: [script("LocalScript", "UIController", uiSource)],
    starterGui: [guiTree, loadingGui(p, intent.title)],
    soundService: [folder("SoundBank", [
      { className: "Sound", name: "Music", props: { soundId: "", volume: 0.35, looped: true, playing: false, attr: { IsMusic: true, BaseVolume: 0.35 } } },
      { className: "Sound", name: "Click", props: { soundId: "rbxasset://sounds/electronicpingshort.wav", volume: 0.4, looped: false, playing: false } },
    ])],
    lighting: [],
    monetization: MONET,
    notes: [
      `${slots} claimable bases; kits clone from ServerStorage.TycoonKit at runtime.`,
      "Deterministic tweened drop economy (no physics-dependent income).",
      "5 purchasable upgrades incl. 2x upgrader beam; buttons verify ownership + cash server-side.",
      "Earnings persist via DataStore (TycoonProfile.earned).",
    ],
  };
}

void frame; void hex;
