import { GameBuild, BuildInput } from "./types";
import { part, folder, spawn, remote, script, model, pal, frame } from "@/lib/gen/builder";
import { ground, rng, billboardText, vegetation, building, fenceRun, tree, portal } from "@/lib/gen/world";
import { hudChips, sideRail, shopPanel, settingsPanel, toastArea, loadingGui, panelFrame, uiControllerSource } from "@/lib/gen/ui";
import { GEN_HEADER, REMOTES_MODULE, DATA_SERVICE_MODULE, FORMAT_MODULE, lightingSetupScript } from "@/lib/luau/shared";
import { MOB_AI_MODULE, mobRig, swordTool, PICKUP_RUNTIME } from "@/lib/luau/gamebits";
import { MONETIZATION_SERVER, shopConfigModule, type MonetizationSpec } from "@/lib/gen/monet";
import type { NodeSpec } from "@/lib/types";

const MONET: MonetizationSpec = {
  products: [
    { key: "Coins800", name: "800 Coins", description: "Adventurer's purse of 800 coins.", price: 69, kind: "currency", payload: { currency: "Coins", amount: 800 } },
    { key: "XPElixir", name: "2x XP Elixir (15 min)", description: "Double experience for 15 minutes.", price: 89, kind: "boost", payload: { minutes: 15 } },
  ],
  passes: [
    { key: "VIP2XP", name: "VIP Adventurer", description: "Permanent 2x XP.", price: 349, perk: "vipXp" },
    { key: "KnightArmor", name: "Knight's Oath", description: "+50 max health on every spawn, royal aura.", price: 499, perk: "knightArmor" },
  ],
};

const GEAR = [
  { key: "IronSword", name: "Iron Sword", cost: 250, dmg: 24, color: "C7CBD1" },
  { key: "KnightSword", name: "Knight's Blade", cost: 800, dmg: 40, color: "8FB6FF" },
] as const;

export function buildRpg({ intent, seed }: BuildInput): GameBuild {
  const p = pal(intent.style);
  const rand = rng(seed + ":rpg");

  // ----- Village -----
  const village = model("Village", [
    building(p, { x: -30, z: -34, w: 24, d: 18, floors: 1, name: "ElderHall", sign: "ELDER'S HALL", interior: true }),
    building(p, { x: 12, z: -40, w: 22, d: 16, floors: 2, name: "Blacksmith", sign: "BLACKSMITH", interior: true }),
    building(p, { x: 48, z: -26, w: 20, d: 16, floors: 1, name: "SupplyShop", sign: "SUPPLIES", interior: true }),
    // anvil outside blacksmith
    part({ name: "Anvil", pos: [24, 1.4, -28], size: [3.4, 1.6, 1.6], color: "3A3F4A", material: "Metal" }),
    // well
    part({ name: "WellBase", pos: [-2, 1, -18], size: [6, 2, 6], color: "8B8D94", material: "Cobblestone", shape: "Cylinder" }),
    part({ name: "WellRoofPost1", pos: [-4, 3.4, -18], size: [0.6, 3, 0.6], color: p.trunk, material: "Wood" }),
    part({ name: "WellRoofPost2", pos: [0, 3.4, -18], size: [0.6, 3, 0.6], color: p.trunk, material: "Wood" }),
    part({ name: "WellRoof", pos: [-2, 5.4, -18], size: [7, 0.8, 4], color: p.roof, material: "WoodPlanks" }),
    // quest board
    part({ name: "QuestBoard", pos: [-14, 2.6, -6], size: [8, 4, 0.6], color: p.wood, material: "Wood", children: [billboardText("QUESTS", "FFD54A")] }),
    fenceRun(p, [-46, 0, -8], [-46, 0, 24]),
    fenceRun(p, [60, 0, -10], [60, 0, 20]),
  ]);

  // Quest NPC
  const npc = mobRig("ElderMara", { color: "D9B18C", h: 5.6, health: 100, speed: 0, pos: [-18, 1, -8], damage: 0 });
  npc.props = { attr: { AIS_Rig: true, IsNPC: true } };
  const prompt: NodeSpec = {
    className: "ProximityPrompt",
    name: "TalkPrompt",
    props: { actionText: "Talk", objectText: "Elder Mara", holdDuration: 0, maxDistance: 10 },
  };
  const npcTorso = (npc.children ?? []).find((c) => c.name === "Torso");
  if (npcTorso) npcTorso.children = [...(npcTorso.children ?? []), prompt];

  // ----- Forest mob pen -----
  const pen: NodeSpec = model("MobPen", [
    part({ name: "PenFloor", pos: [0, 0.25, -140], size: [90, 0.5, 80], color: "3E5B3A", material: "Grass", castShadow: false }),
    part({ name: "Sign", pos: [0, 5, -98], size: [10, 6, 0.8], color: p.uiPanel, material: "SmoothPlastic", children: [billboardText("SLIME HOLLOW\nDanger!", "8BC34A")] }),
    ...[0, 1, 2, 3].flatMap((i) => {
      const x = -30 + i * 20;
      return [part({ name: "SlimeSpawn" + (i + 1), pos: [x, 3, -140], size: [2, 6, 2], color: "8BC34A", material: "Neon", transparency: 1, canCollide: false })];
    }),
  ]);
  // crystals (pickups awarding Crystals currency)
  const crystals: NodeSpec[] = [];
  for (let i = 0; i < 6; i++) {
    const a = rand() * Math.PI * 2;
    const r = 10 + rand() * 30;
    const c = part({
      name: "Pickup",
      pos: [Math.cos(a) * r, 1.6, -140 + Math.sin(a) * 24],
      size: [2, 3, 2],
      color: "7FDBFF",
      material: "Glass",
      castShadow: false,
      attr: { Currency: "Crystals", Value: 1, Respawn: 30 },
    });
    crystals.push(c);
  }

  const slimeTemplate = mobRig("Slime", { color: "67D27A", h: 3.4, health: 40, speed: 9, pos: [0, 4, 0], damage: 8, rewardCoins: 12, rewardXp: 14 });

  const rpgService = `${GEN_HEADER}
-- RPGService: quests, XP/levels, gear shop, mob spawner. Server authoritative.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerScriptService = game:GetService("ServerScriptService")
local ServerStorage = game:GetService("ServerStorage")

local Remotes = require(ReplicatedStorage.Modules.RemoteService)
local DataService = require(ServerScriptService.Modules.DataService)
local Monetization = require(ServerScriptService.MonetizationServer)
local MobAI = require(ServerScriptService.Modules.MobAI)
local Format = require(ReplicatedStorage.Modules.Format)

local profile = DataService.store("RpgProfile", { coins = 0, xp = 0, level = 1, crystals = 0, gear = "StarterSword", questKills = 0, questCrystals = 0 })
local xpBoostUntil: {[Player]: number} = {}

local QUESTS = {
	{ key = "slimes", text = "Slay 6 slimes in Slime Hollow", goal = 6, field = "questKills", xp = 80, coins = 120 },
	{ key = "crystals", text = "Gather 5 crystals in Slime Hollow", goal = 5, field = "questCrystals", xp = 60, coins = 60 },
}

local GEAR = {
${GEAR.map((g) => `\t["${g.key}"] = { cost = ${g.cost}, dmg = ${g.dmg}, color = "${g.color}" },`).join("\n")}
}

local function weldModel(m: Model)
	local root = m:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not root then return end
	for _, d in ipairs(m:GetDescendants()) do
		if d:IsA("BasePart") and d ~= root then
			local w = Instance.new("WeldConstraint")
			w.Part0 = root w.Part1 = d w.Parent = root
			d.Anchored = false
			if d.Name ~= "HumanoidRootPart" then d.CanCollide = false end
		end
	end
	root.Anchored = false
end

local function xpNext(level: number): number
	return 100 + (level - 1) * 40
end

local function xpMult(player: Player): number
	local m = 1
	if Monetization.ownsPass(player, "VIP2XP") then m *= 2 end
	if xpBoostUntil[player] and xpBoostUntil[player] > os.clock() then m *= 2 end
	return m
end

local function pushStats(player: Player)
	local data = profile.get(player)
	if not data then return end
	Remotes.fireClient(player, "UpdateStats", {
		Level = data.level,
		XP = data.xp .. "/" .. xpNext(data.level),
		Coins = Format.commas(data.coins),
		Crystals = data.crystals,
		Gear = data.gear,
	})
end

local function addXp(player: Player, amount: number)
	local data = profile.get(player)
	if not data then return end
	data.xp += math.floor(amount * xpMult(player))
	while data.xp >= xpNext(data.level) do
		data.xp -= xpNext(data.level)
		data.level += 1
		Remotes.fireClient(player, "ShowResult", { title = "LEVEL UP!", subtitle = "You are now level " .. data.level .. ".", tone = "good" })
	end
	local ls = player:FindFirstChild("leaderstats")
	local lvl = ls and ls:FindFirstChild("Level")
	if lvl and lvl:IsA("IntValue") then lvl.Value = data.level end
	pushStats(player)
end

local function addCoins(player: Player, amount: number)
	local data = profile.get(player)
	if not data then return end
	data.coins += amount
	pushStats(player)
end

-- Quest tracking via quest board + NPC (auto-assign on talk)
local function questStatus(player: Player): string
	local data = profile.get(player)
	if not data then return "" end
	local lines = {}
	for _, q in ipairs(QUESTS) do
		local cur = math.min(data[q.field], q.goal)
		table.insert(lines, "- " .. q.text .. "  (" .. cur .. "/" .. q.goal .. ")")
	end
	return table.concat(lines, "\\n")
end

-- NPC prompt
local npc = workspace.Village:FindFirstChild("NpcMara") or workspace:FindFirstChild("ElderMara", true)
do
	local elder = workspace:FindFirstChild("ElderMara", true)
	if elder then
		local prompt = elder:FindFirstChild("TalkPrompt", true)
		if prompt and prompt:IsA("ProximityPrompt") then
			prompt.Triggered:Connect(function(player)
				Remotes.fireClient(player, "Notify", { title = "Elder Mara", body = "Press on quests below: " .. "\\n" .. questStatus(player), tone = nil })
				Remotes.fireClient(player, "UpdateStats", { Quests = questStatus(player) })
			end)
		end
	end
end

-- Mob spawner
local pen = workspace:WaitForChild("MobPen")
local slimeTemplate = ServerStorage:WaitForChild("Slime")
local spawnPoints = {}
for _, d in ipairs(pen:GetChildren()) do
	if d.Name:match("^SlimeSpawn") and d:IsA("BasePart") then table.insert(spawnPoints, d) end
end
local slimeCount = 0
local MAX_SLIMES = 6

local function spawnSlime()
	if #spawnPoints == 0 or slimeCount >= MAX_SLIMES then return end
	local sp = spawnPoints[math.random(1, #spawnPoints)]
	local slime = slimeTemplate:Clone()
	slime.Parent = workspace
	weldModel(slime)
	local root = slime:FindFirstChild("HumanoidRootPart") :: BasePart
	root.CFrame = sp.CFrame
	slimeCount += 1
	local hum = slime:FindFirstChildOfClass("Humanoid")
	MobAI.run(slime, function(killer: Player)
		addCoins(killer, slime:GetAttribute("RewardCoins") or 10)
		addXp(killer, slime:GetAttribute("RewardXp") or 10)
		local data = profile.get(killer)
		if data then
			data.questKills = math.min(data.questKills + 1, 6)
			Remotes.fireClient(killer, "UpdateStats", { Quests = questStatus(killer) })
		end
	end)
	if hum then
		hum.Died:Connect(function()
			slimeCount -= 1
		end)
	end
end
task.spawn(function()
	while true do
		spawnSlime()
		task.wait(6)
	end
end)

-- Crystal quest progress via Crystals leaderstat changes
local function watchCrystals(player: Player, stat: IntValue)
	stat.Changed:Connect(function(v)
		local data = profile.get(player)
		if not data then return end
		if v > (data.crystals) then
			data.questCrystals = math.min(data.questCrystals + (v - data.crystals), 5)
		end
		data.crystals = v
		Remotes.fireClient(player, "UpdateStats", { Quests = questStatus(player) })
		pushStats(player)
	end)
end

-- Gear shop (coins)
Remotes.onEvent("BuyGear", function(player, key: any)
	if type(key) ~= "string" or not GEAR[key] then return end
	local data = profile.get(player)
	if not data then return end
	local def = GEAR[key]
	if data.gear == key then return end
	if data.coins < def.cost then
		Remotes.fireClient(player, "Notify", { title = "Too poor", body = def.key .. " costs " .. def.cost .. " coins.", tone = "bad" })
		return
	end
	data.coins -= def.cost
	data.gear = key
	equipGear(player, key)
	pushStats(player)
	Remotes.fireClient(player, "Notify", { title = "Equipped", body = def.key .. " is in your hands.", tone = "good" })
end)

function equipGear(player: Player, key: string?)
	local toolName = key or profile.get(player).gear
	local template = ServerStorage:FindFirstChild(toolName)
	if not template then return end
	for _, t in ipairs(player.Backpack:GetChildren()) do t:Destroy() end
	local char = player.Character
	if char then
		for _, t in ipairs(char:GetChildren()) do if t:IsA("Tool") then t:Destroy() end end
	end
	local tool = template:Clone()
	tool.Parent = player.Backpack
end

Monetization.registerReward("Coins800", function(player) addCoins(player, 800) return true end)
Monetization.registerReward("XPElixir", function(player)
	xpBoostUntil[player] = os.clock() + 900
	return true
end)
Monetization.registerPerk("vipXp", function() end)
Monetization.registerPerk("knightArmor", function(player, active)
	local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
	if hum and active then
		hum.MaxHealth = math.max(hum.MaxHealth, 150)
		hum.Health = hum.MaxHealth
	end
end)

Players.PlayerAdded:Connect(function(player)
	local data = profile.load(player)
	local ls = Instance.new("Folder") ls.Name = "leaderstats"
	local lvl = Instance.new("IntValue") lvl.Name = "Level" lvl.Value = data.level lvl.Parent = ls
	local coins = Instance.new("IntValue") coins.Name = "Coins" coins.Value = data.coins coins.Parent = ls
	local cry = Instance.new("IntValue") cry.Name = "Crystals" cry.Value = data.crystals cry.Parent = ls
	ls.Parent = player
	watchCrystals(player, cry)
	player.CharacterAdded:Connect(function()
		task.wait(0.5)
		equipGear(player)
		Monetization.applyPerksOnSpawn(player)
	end)
	pushStats(player)
end)

-- coin leaderstat sync
task.spawn(function()
	while true do
		task.wait(3)
		for _, player in ipairs(Players:GetPlayers()) do
			local data = profile.get(player)
			local ls = player:FindFirstChild("leaderstats")
			if data and ls then
				local c = ls:FindFirstChild("Coins")
				if c and c:IsA("IntValue") and c.Value ~= data.coins then c.Value = math.floor(data.coins) end
			end
		end
	end
end)

DataService.bindGlobal(true)
print("[RPGService] online")
`;

  // ----- UI -----
  const chips = hudChips(p, [
    { key: "Level", label: "Level", color: "FFD54A" },
    { key: "XP", label: "XP", color: "8FB6FF" },
    { key: "Coins", label: "Coins", color: "FFC24F" },
    { key: "Crystals", label: "Crystals", color: "7FDBFF" },
  ]);
  const rail = sideRail(p, [
    { action: "Open_Shop", text: "SHOP", color: p.uiAccent },
    { action: "Open_Quests", text: "QUEST", color: "8BC34A" },
    { action: "Open_Gear", text: "GEAR", color: "C7CBD1" },
    { action: "Open_Settings", text: "SET", color: "9AA3B8" },
  ]);

  const questsPanel = panelFrame(p, "Quests", "QUEST LOG", [460, 260], [
    { className: "TextLabel", name: "QuestList", props: { posUDim2: [0, 20, 0, 14], sizeUDim2: [1, -40, 1, -28], text: "Talk to Elder Mara in the village.", textColor: "C9D2E6", textSize: 16, textX: "Left", textY: "Top", wrapped: true, bgTransparency: 1, font: "SourceSans" } },
    { className: "TextButton", name: "Act_Talk", props: { anchor: [0.5, 1], posUDim2: [0.5, 0, 1, -16], sizeUDim2: [0, 220, 0, 40], bg: hexN(p.uiAccent), text: "FIND ELDER MARA", textColor: "10121A", textScaled: true, borderSize: 0 }, children: [{ className: "UICorner", name: "C", props: { radius: 10 } }] },
  ]);

  const gearRows: NodeSpec[] = GEAR.map((g, i) =>
    frame("Gear_" + g.key, {
      posUDim2: [0, 0, 0, i * 62],
      sizeUDim2: [1, -24, 0, 56],
      bg: hexN(p.uiPanel),
      bgTransparency: 0.12,
      borderSize: 0,
    }, [
      { className: "UICorner", name: "Corner", props: { radius: 10 } },
      { className: "TextLabel", name: "Info", props: { posUDim2: [0, 14, 0, 0], sizeUDim2: [1, -140, 1, 0], text: `${g.name} — ${g.dmg} dmg — ${g.cost} coins`, textColor: hexN(p.uiText), textScaled: true, textX: "Left", bgTransparency: 1, font: "SourceSansBold" } },
      { className: "TextButton", name: "BuyGear_" + g.key, props: { anchor: [1, 0.5], posUDim2: [1, -10, 0.5, 0], sizeUDim2: [0, 100, 0, 38], bg: hexN(p.uiAccent), text: "BUY", textColor: "10121A", textScaled: true, borderSize: 0 }, children: [{ className: "UICorner", name: "C", props: { radius: 8 } }] },
    ]),
  );
  const gearPanel = panelFrame(p, "Gear", "BLACKSMITH — GEAR", [480, 110 + GEAR.length * 62], gearRows);

  const guiTree: NodeSpec = {
    className: "ScreenGui", name: "AIGame",
    props: { resetOnSpawn: false, displayOrder: 0, ignoreInset: true, zBehavior: 1, enabled: true },
    children: [chips, rail, shopPanel(p, MONET), settingsPanel(p), questsPanel, gearPanel, toastArea(p)],
  };

  const hooks = `onStats = function(stats)
	if stats.Quests then
		local list = GUI:FindFirstChild("QuestList", true)
		if list and list:IsA("TextLabel") then list.Text = stats.Quests end
	end
end
onButton = function(name)
	if name:sub(1, 8) == "BuyGear_" then
		Remotes.fireServer("BuyGear", name:sub(9))
	elseif name == "Act_Talk" then
		toast("Elder Mara", "She waits in the village center, by the quest board.")
	end
end`;

  const uiSource = uiControllerSource({ guiName: "AIGame", hooks });

  return {
    workspace: [
      folder("Environment", [
        ground(p, 0, -60, 560),
        vegetation(p, 0, -40, 70, 220, 70, rand, "oak"),
        tree(p, -50, -100, "pine", rand), tree(p, 46, -110, "oak", rand), tree(p, -12, -170, "pine", rand),
        portal(p, 0, -60, "SLIME HOLLOW", "8BC34A"),
      ]),
      village,
      npc,
      pen,
      folder("Pickups", crystals),
      spawn("SpawnLocation", { pos: [0, 0.75, 10], size: [8, 1.5, 8], color: "9AF2A0", material: "Neon", neutral: true }),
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
        remote("RemoteEvent", "BuyGear"),
      ]),
      shopConfigModule(MONET),
    ],
    server: [
      folder("Modules", [
        { className: "ModuleScript", name: "DataService", source: DATA_SERVICE_MODULE },
        { className: "ModuleScript", name: "MobAI", source: MOB_AI_MODULE },
      ]),
      { className: "ModuleScript", name: "MonetizationServer", source: MONETIZATION_SERVER },
      script("Script", "RPGService", rpgService),
      script("Script", "PickupRuntime", PICKUP_RUNTIME),
      script("Script", "LightingSetup", lightingSetupScript(p.atmosphere)),
      script("Script", "Main", `${GEN_HEADER}print("[Main] RPG servers up")`),
    ],
    serverStorage: [
      slimeTemplate,
      swordTool("StarterSword", "8A8F98", 12),
      swordTool("IronSword", "C7CBD1", 24),
      swordTool("KnightSword", "8FB6FF", 40),
    ],
    starterPlayer: [script("LocalScript", "UIController", uiSource)],
    starterGui: [guiTree, loadingGui(p, intent.title)],
    soundService: [folder("SoundBank", [
      { className: "Sound", name: "Music", props: { soundId: "", volume: 0.35, looped: true, playing: false, attr: { IsMusic: true, BaseVolume: 0.35 } } },
      { className: "Sound", name: "Click", props: { soundId: "rbxasset://sounds/electronicpingshort.wav", volume: 0.4, looped: false, playing: false } },
      { className: "Sound", name: "Swing", props: { soundId: "rbxasset://sounds/swordslash.wav", volume: 0.5, looped: false, playing: false } },
    ])],
    lighting: [],
    monetization: MONET,
    notes: [
      "Village with 3 enterable buildings, quest NPC with ProximityPrompt, blacksmith gear shop (coins).",
      "Slime Hollow mob pen: respawning slimes, chase AI, XP/coin rewards, kill attribution.",
      "Quest log updates live; two quest lines (slay 6 slimes, gather 5 crystals).",
      "XP curve with level-ups; 2x XP elixir + VIP + Knight's Oath game passes.",
    ],
  };
}

function hexN(c: string): string { return c.replace("#", "").toUpperCase(); }
void frame; void portal;
