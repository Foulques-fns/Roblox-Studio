import { GameBuild, BuildInput } from "./types";
import { part, folder, spawn, remote, script, model, pal } from "@/lib/gen/builder";
import { ground, plaza, vegetation, mountainRing, rng, billboardText, portal, building } from "@/lib/gen/world";
import { hudChips, sideRail, shopPanel, settingsPanel, resultScreen, toastArea, loadingGui, panelFrame, uiControllerSource } from "@/lib/gen/ui";
import { frame } from "@/lib/gen/builder";
import { GEN_HEADER, REMOTES_MODULE, DATA_SERVICE_MODULE, FORMAT_MODULE, lightingSetupScript, SOUND_SERVICE_MODULE } from "@/lib/luau/shared";
import { PICKUP_RUNTIME } from "@/lib/luau/gamebits";
import { MONETIZATION_SERVER, shopConfigModule, type MonetizationSpec } from "@/lib/gen/monet";
import type { NodeSpec } from "@/lib/types";

const ZONES = [
  { name: "Meadow", req: 0, color: "66BB6A" },
  { name: "Desert", req: 500, color: "E0C56E" },
  { name: "Frost", req: 5000, color: "7FDBFF" },
  { name: "Volcano", req: 50000, color: "FF6E4A" },
];

const PETS = [
  { key: "Dog", mult: 1.2, color: "C98A4B", cost: 100 },
  { key: "Cat", mult: 1.5, color: "9AA3B8", cost: 400 },
  { key: "Dragon", mult: 2.5, color: "FF5C5C", cost: 2000 },
];

const MONET: MonetizationSpec = {
  products: [
    { key: "Coins500", name: "500 Coins", description: "Quick stack of 500 coins.", price: 49, kind: "currency", payload: { currency: "Coins", amount: 500 } },
    { key: "Coins2500", name: "2,500 Coins", description: "A serious pouch of coins.", price: 159, kind: "currency", payload: { currency: "Coins", amount: 2500 } },
    { key: "PowerBoost", name: "2x Power (10 min)", description: "Double training gains for 10 minutes.", price: 79, kind: "boost", payload: { minutes: 10 } },
  ],
  passes: [
    { key: "VIP", name: "VIP", description: "Permanent 2x coins.", price: 349, perk: "vipCoins" },
  ],
};

export function buildSimulator({ intent, seed }: BuildInput): GameBuild {
  const p = pal(intent.style);
  const rand = rng(seed + ":sim");

  // ----- World: plaza + 4 zone fields in a row + sell pad + rebirth altar -----
  const world: NodeSpec[] = [
    ground(p, 0, 0, 560),
    mountainRing(p, 220, 0, 0, 12, rand),
    vegetation(p, 0, 0, 60, 200, 60, rand, "blobs"),
    plaza(p, 0, 0, 26, rand),
    spawn("SpawnLocation", { pos: [0, 0.75, 8], size: [8, 1.5, 8], color: "9AF2A0", material: "Neon", neutral: true }),
  ];

  const zoneModels: NodeSpec[] = [];
  const zoneX = [-150, -50, 50, 150];
  ZONES.forEach((z, i) => {
    const zx = zoneX[i];
    zoneModels.push(model("Zone_" + z.name, [
      part({ name: "Field", pos: [zx, 0.25, -120], size: [80, 0.5, 80], color: z.color, material: p.groundMaterial, castShadow: false }),
      portal(p, zx + 44, -80, z.name + (z.req > 0 ? " — " + z.req + " power" : ""), hexOf(z.color)),
      // Gate part (server opens/closes by qualification)
      gate(z.name, zx + 44, -110, z.color, z.req),
      // Training circles
      part({ name: "TrainRing", pos: [zx, 0.6, -120], size: [18, 0.7, 18], color: z.color, material: "SmoothPlastic", shape: "Cylinder", canCollide: false, castShadow: false }),
      // Floating pickups
      ...pickups(z.color, zx, -120, 6 + i * 2, i),
    ]));
  });

  function gate(name: string, x: number, z: number, color: string, req: number): NodeSpec {
    const g = part({
      name: "Gate_" + name,
      pos: [x, 4.2, z],
      size: [16, 8.4, 1],
      color,
      material: "ForceField",
      transparency: req > 0 ? 0.35 : 1,
      canCollide: req > 0,
      castShadow: false,
      children: [billboardText(req > 0 ? `Requires ${req} power` : "Open", "FFFFFF")],
    });
    g.props = { ...g.props, attr: { RequiredPower: req } };
    return g;
  }

  function pickups(color: string, cx: number, cz: number, value: number, zoneIdx: number): NodeSpec[] {
    const out: NodeSpec[] = [];
    for (let i = 0; i < 5; i++) {
      const px = cx + (rand() - 0.5) * 60;
      const pz = cz + (rand() - 0.5) * 60;
      const pk = part({ name: "Pickup", pos: [px, 2.4, pz], size: [2.4, 2.4, 2.4], color, material: "Neon", shape: "Ball", canCollide: false, castShadow: false });
      pk.props = { ...pk.props, attr: { Currency: "Coins", Value: value, Respawn: 15, Zone: zoneIdx } };
      out.push(pk);
    }
    return out;
  }

  // Sell pad + rebirth altar near plaza
  const commerce = model("Commerce", [
    part({ name: "SellPad", pos: [26, 0.7, 14], size: [12, 1.4, 12], color: "39D98A", material: "Neon", shape: "Cylinder", children: [billboardText("SELL POWER", "39FF8A")] }),
    part({ name: "RebirthAltar", pos: [-26, 0.9, 14], size: [12, 1.8, 12], color: "B968FF", material: "Neon", shape: "Cylinder", children: [billboardText("REBIRTH\nCost: 10,000 power", "D2A8FF")] }),
    building(p, { x: 0, z: -42, w: 26, d: 18, floors: 1, name: "PetShop", sign: "PET SHOP", interior: true }),
  ]);

  // Pet templates in ReplicatedStorage for client visuals
  const petTemplates = folder("Pets", PETS.map((pet) =>
    model(pet.key, [
      part({ name: "Body", pos: [0, 0, 0], size: [2.2, 2.2, 2.2], color: pet.color, material: "SmoothPlastic", shape: "Ball", canCollide: false }),
      part({ name: "EyeL", pos: [0, 0, 0], size: [0.4, 0.4, 0.4], color: "11131A", material: "Neon", shape: "Ball", canCollide: false }),
    ]),
  ));

  // ----- Server -----
  const simService = `${GEN_HEADER}
-- SimService: training, selling, rebirths, zones, pets. Fully server-authoritative.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerScriptService = game:GetService("ServerScriptService")

local Remotes = require(ReplicatedStorage.Modules.RemoteService)
local DataService = require(ServerScriptService.Modules.DataService)
local Monetization = require(ServerScriptService.MonetizationServer)
local Format = require(ReplicatedStorage.Modules.Format)
local SoundBank = require(ServerScriptService.Modules.SoundBank)

local profile = DataService.store("SimProfile", { power = 0, coins = 0, rebirths = 0, pet = "" owned = {} })
local SELL_RATE = 0.5 -- coins per power
local REBIRTH_COST = 10000

local boosts: {[Player]: number} = {} -- expiry clock for PowerBoost product

local PET_DEFS = {
${PETS.map((pet) => `\t["${pet.key}"] = { mult = ${pet.mult}, cost = ${pet.cost} },`).join("\n")}
}

local function rebirthMult(data: any): number
	return 1 + data.rebirths * 0.5
end

local function powerMult(player: Player, data: any): number
	local m = rebirthMult(data)
	if data.pet ~= "" and PET_DEFS[data.pet] and data.owned[data.pet] then
		m *= PET_DEFS[data.pet].mult
	end
	if Monetization.ownsPass(player, "VIP") then m *= 2 end
	if boosts[player] and boosts[player] > os.clock() then m *= 2 end
	return m
end

local function pushStats(player: Player)
	local data = profile.get(player)
	if not data then return end
	Remotes.fireClient(player, "UpdateStats", {
		Power = Format.abbreviate(data.power),
		Coins = Format.abbreviate(data.coins),
		Rebirths = data.rebirths,
		Pet = data.pet ~= "" and data.pet or "None",
		Mult = "x" .. string.format("%.1f", powerMult(player, data)),
	})
end

-- Training clicks with per-player cooldown (0.35s) — server validated.
local lastTrain: {[Player]: number} = {}
Remotes.onEvent("Train", function(player)
	local now = os.clock()
	if lastTrain[player] and now - lastTrain[player] < 0.35 then return end
	lastTrain[player] = now
	local char = player.Character
	if not char then return end
	local hum = char:FindFirstChildOfClass("Humanoid")
	if not hum or hum.Health <= 0 then return end
	local data = profile.get(player)
	if not data then return end
	data.power += 1 * powerMult(player, data)
	pushStats(player)
end)

-- Sell: distance-checked so clients can't sell from across the map.
local sellPad = workspace:WaitForChild("Commerce"):WaitForChild("SellPad")
Remotes.onEvent("Sell", function(player)
	local char = player.Character
	local root = char and char:FindFirstChild("HumanoidRootPart")
	if not root then return end
	if (root.Position - sellPad.Position).Magnitude > 14 then
		Remotes.fireClient(player, "Notify", { title = "Too far", body = "Stand on the sell pad.", tone = "bad" })
		return
	end
	local data = profile.get(player)
	if not data or data.power < 10 then return end
	local gained = math.floor(data.power * SELL_RATE)
	data.coins += gained
	data.power = 0
	SoundBank.playOn("Sell", sellPad, 0.6)
	Remotes.fireClient(player, "Notify", { title = "Sold!", body = "+" .. Format.commas(gained) .. " coins", tone = "good" })
	pushStats(player)
end)

Remotes.onEvent("Rebirth", function(player)
	local altar = workspace.Commerce.RebirthAltar
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
	if not root or (root.Position - altar.Position).Magnitude > 14 then return end
	local data = profile.get(player)
	if not data then return end
	if data.power < REBIRTH_COST then
		Remotes.fireClient(player, "Notify", { title = "Not enough power", body = "Rebirth needs " .. Format.commas(REBIRTH_COST) .. " power.", tone = "bad" })
		return
	end
	data.power = 0
	data.rebirths += 1
	pushStats(player)
	Remotes.fireClient(player, "ShowResult", { title = "REBIRTH!", subtitle = "Gains multiplied permanently. Rebirths: " .. data.rebirths, tone = "good" })
end)

-- Pets: buy + equip, cheapest possible verification, server keeps the truth.
Remotes.onEvent("BuyPet", function(player, key: any)
	if type(key) ~= "string" or not PET_DEFS[key] then return end
	local data = profile.get(player)
	if not data then return end
	if data.owned[key] then return end
	local def = PET_DEFS[key]
	if data.coins < def.cost then
		Remotes.fireClient(player, "Notify", { title = "Not enough coins", body = def.key .. " costs " .. def.cost .. " coins.", tone = "bad" })
		return
	end
	data.coins -= def.cost
	data.owned[key] = true
	data.pet = key
	pushStats(player)
	Remotes.fireClient(player, "Notify", { title = "Pet unlocked!", body = key .. " equipped (x" .. def.mult .. " power).", tone = "good" })
end)

Remotes.onEvent("EquipPet", function(player, key: any)
	if type(key) ~= "string" then return end
	local data = profile.get(player)
	if not data then return end
	if key == "None" then data.pet = "" pushStats(player) return end
	if PET_DEFS[key] and data.owned[key] then
		data.pet = key
		pushStats(player)
	end
end)

-- Zone gates open for qualified players (polled, distance based).
task.spawn(function()
	while true do
		task.wait(0.4)
		for _, zone in ipairs(workspace.Zones:GetChildren()) do
			local gate = zone:FindFirstChild(zone.Name:gsub("Zone_", "Gate_"))
			if gate and gate:IsA("BasePart") then
				local req = gate:GetAttribute("RequiredPower") or 0
				if req > 0 then
					local open = false
					for _, pl in ipairs(Players:GetPlayers()) do
						local root = pl.Character and pl.Character:FindFirstChild("HumanoidRootPart")
						local data = profile.get(pl)
						if root and data and (root.Position - gate.Position).Magnitude < 16 and data.power >= req then
							open = true
							break
						end
					end
					gate.Transparency = open and 0.85 or 0.35
					gate.CanCollide = not open
				end
			end
		end
	end
end)

-- Monetization rewards
Monetization.registerReward("Coins500", function(player)
	local data = profile.get(player); assert(data, "no profile")
	data.coins += 500; pushStats(player); return true
end)
Monetization.registerReward("Coins2500", function(player)
	local data = profile.get(player); assert(data, "no profile")
	data.coins += 2500; pushStats(player); return true
end)
Monetization.registerReward("PowerBoost", function(player)
	boosts[player] = os.clock() + 600
	pushStats(player)
	return true
end)
Monetization.registerPerk("vipCoins", function(_player, _active) end) -- applied inside powerMult via ownsPass

Players.PlayerAdded:Connect(function(player)
	local data = profile.load(player)
	local ls = Instance.new("Folder")
	ls.Name = "leaderstats"
	local power = Instance.new("IntValue") power.Name = "Power" power.Parent = ls
	local coins = Instance.new("IntValue") coins.Name = "Coins" coins.Value = data.coins coins.Parent = ls
	local rebirths = Instance.new("IntValue") rebirths.Name = "Rebirths" rebirths.Value = data.rebirths rebirths.Parent = ls
	ls.Parent = player

	-- panel sync loop
	task.spawn(function()
		while player.Parent do
			local d = profile.get(player)
			if d then
				power.Value = math.floor(d.power)
				coins.Value = math.floor(d.coins)
				rebirths.Value = d.rebirths
			end
			task.wait(2)
		end
	end)
	pushStats(player)
	player.CharacterAdded:Connect(function() Monetization.applyPerksOnSpawn(player) end)
end)

DataService.bindGlobal(true)
print("[SimService] online")
`;

  // ----- Client extras: click detector + pet visuals -----
  const trainClicker = `${GEN_HEADER}
-- TrainClicker: sends Train clicks from anywhere (tap/click), throttled by server.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Remotes = require(ReplicatedStorage.Modules.RemoteService)

local player = Players.LocalPlayer
local mouse = player:GetMouse()
mouse.Button1Down:Connect(function()
	Remotes.fireServer("Train")
end)
UserInputService.TouchStarted:Connect(function(_touch, processed)
	if not processed then Remotes.fireServer("Train") end
end)
`;

  const petVisual = `${GEN_HEADER}
-- PetVisual: renders your equipped pet beside your character (client cosmetic).
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Remotes = require(ReplicatedStorage.Modules.RemoteService)

local player = Players.LocalPlayer
local petsFolder = ReplicatedStorage:WaitForChild("Pets")
local current: Model? = nil
local currentName = ""

local function ensurePet(name: string)
	if name == currentName then return end
	currentName = name
	if current then current:Destroy() current = nil end
	if name == "" or name == "None" then return end
	local template = petsFolder:FindFirstChild(name)
	if not template then return end
	current = template:Clone()
	for _, d in ipairs(current:GetDescendants()) do
		if d:IsA("BasePart") then d.Anchored = true d.CanCollide = false end
	end
	current.Parent = workspace
end

Remotes.onEvent("UpdateStats", function(stats: any)
	if stats.Pet then ensurePet(stats.Pet == "None" and "" or stats.Pet) end
end)

RunService.Heartbeat:Connect(function()
	if not current then return end
	local char = player.Character
	local root = char and char:FindFirstChild("HumanoidRootPart")
	if not root then return end
	local t = os.clock()
	local target = root.CFrame * CFrame.new(3.2, 1.4 + math.sin(t * 3) * 0.25, 2.2)
	local body = current:FindFirstChild("Body")
	if body and body:IsA("BasePart") then
		body.CFrame = body.CFrame:Lerp(target, 0.18)
		local eye = current:FindFirstChild("EyeL")
		if eye and eye:IsA("BasePart") then
			eye.CFrame = body.CFrame * CFrame.new(0.45, 0.35, -1.05)
		end
	end
end)
`;

  // ----- UI -----
  const chips = hudChips(p, [
    { key: "Power", label: "Power", color: "4ADE80" },
    { key: "Coins", label: "Coins", color: "FFC24F" },
    { key: "Rebirths", label: "Rebirths", color: "B968FF" },
    { key: "Mult", label: "Mult", color: "66D1FF" },
  ]);
  const rail = sideRail(p, [
    { action: "Open_Shop", text: "SHOP", color: p.uiAccent },
    { action: "Open_Pets", text: "PETS", color: "FF8A5C" },
    { action: "Open_Settings", text: "SET", color: "9AA3B8" },
  ]);

  const petRows: NodeSpec[] = PETS.map((pet, i) =>
    frame("PetRow_" + pet.key, {
      posUDim2: [0, 0, 0, i * 64],
      sizeUDim2: [1, -24, 0, 58],
      bg: hexOf(p.uiPanel),
      bgTransparency: 0.12,
      borderSize: 0,
    }, [
      { className: "UICorner", name: "Corner", props: { radius: 10 } },
      { className: "Frame", name: "Swatch", props: { posUDim2: [0, 10, 0.5, -19], sizeUDim2: [0, 38, 0, 38], bg: pet.color, borderSize: 0 }, children: [{ className: "UICorner", name: "C", props: { radius: 19 } }] },
      {
        className: "TextLabel", name: "Info",
        props: { posUDim2: [0, 58, 0, 4], sizeUDim2: [1, -220, 1, -8], text: `${pet.key}  —  x${pet.mult} power  —  ${pet.cost} coins`, textColor: hexOf(p.uiText), textScaled: true, textX: "Left", bgTransparency: 1, font: "SourceSansBold" },
      },
      { className: "TextButton", name: "BuyPet_" + pet.key, props: { anchor: [1, 0.5], posUDim2: [1, -12, 0.5, -16], sizeUDim2: [0, 94, 0, 30], bg: hexOf(p.uiAccent), text: "BUY", textColor: "10121A", textScaled: true, borderSize: 0 }, children: [{ className: "UICorner", name: "C", props: { radius: 8 } }] },
      { className: "TextButton", name: "EquipPet_" + pet.key, props: { anchor: [1, 0.5], posUDim2: [1, -12, 0.5, 18], sizeUDim2: [0, 94, 0, 26], bg: "2A3040", text: "EQUIP", textColor: hexOf(p.uiText), textScaled: true, borderSize: 0 }, children: [{ className: "UICorner", name: "C", props: { radius: 8 } }] },
    ]),
  );
  const petsPanel = panelFrame(p, "Pets", "PETS", [470, 100 + PETS.length * 64], petRows);

  const guiTree: NodeSpec = {
    className: "ScreenGui", name: "AIGame",
    props: { resetOnSpawn: false, displayOrder: 0, ignoreInset: true, zBehavior: 1, enabled: true },
    children: [chips, rail, shopPanel(p, MONET), settingsPanel(p), petsPanel, resultScreen(p), toastArea(p),
      // Training big button (mobile friendly) + Sell / Rebirth action buttons
      frame("Actions", { anchor: [0.5, 1], posUDim2: [0.5, 0, 1, -18], sizeUDim2: [0, 560, 0, 72], bgTransparency: 1 }, [
        { className: "TextButton", name: "Act_Train", props: { posUDim2: [0, 0, 0, 0], sizeUDim2: [0, 180, 0, 64], bg: hexOf(p.uiAccent), text: "TRAIN", textColor: "10121A", textScaled: true, borderSize: 0 }, children: [{ className: "UICorner", name: "C", props: { radius: 14 } }, { className: "UIGradient", name: "G", props: { color: [[0, hexOf(p.uiAccent)], [1, hexOf(p.primary)]], rotation: 45 } }] },
        { className: "TextButton", name: "Act_Sell", props: { posUDim2: [0, 190, 0, 0], sizeUDim2: [0, 180, 0, 64], bg: "39D98A", text: "SELL", textColor: "10121A", textScaled: true, borderSize: 0 }, children: [{ className: "UICorner", name: "C", props: { radius: 14 } }] },
        { className: "TextButton", name: "Act_Rebirth", props: { posUDim2: [0, 380, 0, 0], sizeUDim2: [0, 180, 0, 64], bg: "B968FF", text: "REBIRTH", textColor: "10121A", textScaled: true, borderSize: 0 }, children: [{ className: "UICorner", name: "C", props: { radius: 14 } }] },
      ]),
    ],
  };

  const hooks = `onStats = function(stats) end
onButton = function(name)
	if name == "Act_Train" then Remotes.fireServer("Train")
	elseif name == "Act_Sell" then Remotes.fireServer("Sell")
	elseif name == "Act_Rebirth" then Remotes.fireServer("Rebirth")
	elseif name:sub(1, 7) == "BuyPet_" then Remotes.fireServer("BuyPet", name:sub(8))
	elseif name:sub(1, 9) == "EquipPet_" then Remotes.fireServer("EquipPet", name:sub(10)) end
end`;

  const uiSource = uiControllerSource({ guiName: "AIGame", hooks });

  return {
    workspace: [
      folder("Environment", world),
      commerce,
      folder("Zones", zoneModels),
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
        remote("RemoteEvent", "Train"),
        remote("RemoteEvent", "Sell"),
        remote("RemoteEvent", "Rebirth"),
        remote("RemoteEvent", "BuyPet"),
        remote("RemoteEvent", "EquipPet"),
      ]),
      shopConfigModule(MONET),
      petTemplates,
    ],
    server: [
      folder("Modules", [
        { className: "ModuleScript", name: "DataService", source: DATA_SERVICE_MODULE },
        { className: "ModuleScript", name: "SoundBank", source: SOUND_SERVICE_MODULE },
      ]),
      { className: "ModuleScript", name: "MonetizationServer", source: MONETIZATION_SERVER },
      script("Script", "SimService", simService),
      script("Script", "PickupRuntime", PICKUP_RUNTIME),
      script("Script", "LightingSetup", lightingSetupScript(p.atmosphere)),
      script("Script", "Main", `${GEN_HEADER}print("[Main] Simulator servers up")`),
    ],
    serverStorage: [],
    starterPlayer: [
      script("LocalScript", "UIController", uiSource),
      script("LocalScript", "TrainClicker", trainClicker),
      script("LocalScript", "PetVisual", petVisual),
    ],
    starterGui: [guiTree, loadingGui(p, intent.title)],
    soundService: [folder("SoundBank", [
      { className: "Sound", name: "Music", props: { soundId: "", volume: 0.35, looped: true, playing: false, attr: { IsMusic: true, BaseVolume: 0.35 } } },
      { className: "Sound", name: "Click", props: { soundId: "rbxasset://sounds/electronicpingshort.wav", volume: 0.4, looped: false, playing: false } },
      { className: "Sound", name: "Sell", props: { soundId: "rbxasset://sounds/impact_water.mp3", volume: 0.6, looped: false, playing: false } },
    ])],
    lighting: [],
    monetization: MONET,
    notes: [
      "4 unlockable zones (Meadow -> Volcano) gated by live power checks.",
      "Server-authoritative train/sell/rebirth with distance validation and cooldowns.",
      "3 pets with real multipliers; client-side cosmetic follow.",
      `Pickups spawn ${5 * ZONES.length} collectible orbs with respawn timers.`,
    ],
  };
}

function hexOf(c: string): string {
  return c.replace("#", "").toUpperCase();
}
