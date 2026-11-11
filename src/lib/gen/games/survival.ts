import { GameBuild, BuildInput } from "./types";
import { part, folder, spawn, remote, script, model, pal, frame } from "@/lib/gen/builder";
import { ground, rng, billboardText, vegetation, mountainRing } from "@/lib/gen/world";
import { cityDistrict } from "@/lib/gen/city";
import { hudChips, sideRail, shopPanel, settingsPanel, resultScreen, toastArea, loadingGui, panelFrame, uiControllerSource } from "@/lib/gen/ui";
import { GEN_HEADER, REMOTES_MODULE, DATA_SERVICE_MODULE, FORMAT_MODULE, lightingSetupScript } from "@/lib/luau/shared";
import { MOB_AI_MODULE, mobRig, swordTool } from "@/lib/luau/gamebits";
import { MONETIZATION_SERVER, shopConfigModule, type MonetizationSpec } from "@/lib/gen/monet";
import type { NodeSpec } from "@/lib/types";

const MONET: MonetizationSpec = {
  products: [
    { key: "Coins400", name: "400 Coins", description: "Stack of 400 survivor coins.", price: 49, kind: "currency", payload: { currency: "Coins", amount: 400 } },
    { key: "Revive", name: "Revive", description: "Rejoin the current round instantly.", price: 99, kind: "consumable", payload: {} },
  ],
  passes: [
    { key: "VIP2X", name: "VIP", description: "Permanent 2x kill coins.", price: 299, perk: "vipCoins" },
    { key: "GoldenSword", name: "Golden Sword", description: "Spawn every round with a 35-damage golden sword.", price: 449, perk: "goldenSword" },
  ],
};

const WAVES = { small: 5, medium: 8, large: 12 } as const;

export function buildSurvival({ intent, seed }: BuildInput): GameBuild {
  const p = pal(intent.style);
  const rand = rng(seed + ":surv");
  const waveCount = WAVES[intent.scale];

  // ----- Arena (radius ~70) with walls, cover, torches -----
  const arenaChildren: NodeSpec[] = [];
  arenaChildren.push(part({ name: "ArenaFloor", pos: [0, 0.2, 0], size: [150, 0.4, 150], color: p.secondary, material: "Slate", castShadow: false }));
  const R = 76;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const x = Math.cos(a) * R;
    const z = Math.sin(a) * R;
    arenaChildren.push(part({ name: "Wall", pos: [x, 5, z], size: [30, 10, 2], color: "3A3F4A", material: "Concrete", rot: [0, -(a * 180) / Math.PI + 90, 0] }));
  }
  // cover blocks
  for (let i = 0; i < 10; i++) {
    const a = rand() * Math.PI * 2;
    const r = 20 + rand() * 45;
    arenaChildren.push(part({ name: "Cover", pos: [Math.cos(a) * r, 2.2, Math.sin(a) * r], size: [4 + rand() * 6, 4.4, 2 + rand() * 3], color: "4A5160", material: "Concrete", rot: [0, rand() * 360, 0] }));
  }
  // torches on walls
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const x = Math.cos(a) * (R - 3);
    const z = Math.sin(a) * (R - 3);
    arenaChildren.push(part({
      name: "Torch", pos: [x, 8.6, z], size: [1.4, 1.8, 1.4], color: "FF8A3D", material: "Neon",
      light: { brightness: 3, range: 24, color: "FF9A4D" },
      emitter: { rate: 14, lifetime: [0.4, 0.9], speed: [2, 4], size: [[0, 1.4], [1, 0.1]], transparency: [[0, 0.3], [1, 1]], color: [[0, "FFB14D"], [1, "FF5C2E"]], spread: [8, 8], lightEmission: 1 },
    }));
  }
  // mob spawn points (invisible anchors)
  const spawnPoints: NodeSpec[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    spawnPoints.push(part({ name: "MobSpawn" + (i + 1), pos: [Math.cos(a) * (R - 8), 3, Math.sin(a) * (R - 8)], size: [2, 6, 2], color: "FF4D4D", material: "Neon", transparency: 1, canCollide: false }));
  }
  // player ring spawn pads in arena
  const ringPads: NodeSpec[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ringPads.push(part({ name: "ArenaSpot" + (i + 1), pos: [Math.cos(a) * 12, 1, Math.sin(a) * 12], size: [4, 0.4, 4], color: "66D1FF", material: "Neon", transparency: 0.4, canCollide: false, castShadow: false }));
  }

  // ----- Sky lobby -----
  const lobby = model("Lobby", [
    part({ name: "Deck", pos: [0, 120, 260], size: [80, 2, 80], color: p.uiPanel, material: "SmoothPlastic" }),
    part({ name: "DeckRing", pos: [0, 121.1, 260], size: [82, 0.3, 82], color: p.uiAccent, material: "Neon", castShadow: false, canCollide: false }),
    part({ name: "Crystal", pos: [0, 126, 260], size: [4, 8, 4], color: p.uiAccent, material: "Glass", rot: [0, 45, 0], light: { brightness: 2, range: 30, color: hexS(p.uiAccent) }, children: [billboardText("SURVIVE THE NIGHT", hexS(p.uiAccent))] }),
    spawn("LobbySpawn", { pos: [0, 121.75, 266], size: [8, 1.5, 8], color: "9AF2A0", material: "Neon", neutral: true }),
  ]);

  const zombieTemplate = mobRig("Zombie", { color: "5A7D4C", h: 5.4, health: 60, speed: 11, pos: [0, 6, 0], damage: 12, rewardCoins: 15, rewardXp: 0 });

  const roundService = `${GEN_HEADER}
-- RoundService: intermission -> waves -> resolution. Server authoritative.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerScriptService = game:GetService("ServerScriptService")
local ServerStorage = game:GetService("ServerStorage")

local Remotes = require(ReplicatedStorage.Modules.RemoteService)
local DataService = require(ServerScriptService.Modules.DataService)
local Monetization = require(ServerScriptService.MonetizationServer)
local MobAI = require(ServerScriptService.Modules.MobAI)
local Format = require(ReplicatedStorage.Modules.Format)

local TOTAL_WAVES = ${waveCount}
local INTERMISSION = 18

local profile = DataService.store("SurvProfile", { coins = 0, wins = 0, kills = 0 })

local arena = workspace:WaitForChild("Arena")
local mobSpawns = {}
for _, d in ipairs(arena:GetChildren()) do
	if d.Name:match("^MobSpawn") and d:IsA("BasePart") then table.insert(mobSpawns, d) end
end
local arenaSpots = {}
for _, d in ipairs(arena:GetChildren()) do
	if d.Name:match("^ArenaSpot") and d:IsA("BasePart") then table.insert(arenaSpots, d) end
end
local lobbySpawn = workspace.Lobby:WaitForChild("LobbySpawn")
local zombieTemplate = ServerStorage:WaitForChild("Zombie")
local swordTemplate = ServerStorage:WaitForChild("SurvivalSword")
local goldenTemplate = ServerStorage:WaitForChild("GoldenSword")

local function weldModel(m: Model)
	local root = m:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not root then return end
	for _, d in ipairs(m:GetDescendants()) do
		if d:IsA("BasePart") and d ~= root then
			local w = Instance.new("WeldConstraint")
			w.Part0 = root w.Part1 = d w.Parent = root
			d.Anchored = false d.CanCollide = false
		end
	end
	root.Anchored = false
end

local state = { phase = "waiting", wave = 0, timeLeft = 0, alive = 0 }
local inRound: {[Player]: boolean} = {}
local dead: {[Player]: boolean} = {}
local liveMobs: {Model} = {}

local function broadcast()
	local alive = 0
	for _, pl in ipairs(Players:GetPlayers()) do
		if inRound[pl] and not dead[pl] then alive += 1 end
	end
	state.alive = alive
	for _, pl in ipairs(Players:GetPlayers()) do
		local data = profile.get(pl)
		Remotes.fireClient(pl, "UpdateStats", {
			Wave = state.phase == "wave" and (state.wave .. "/" .. TOTAL_WAVES) or "—",
			Zombies = #liveMobs,
			Alive = alive,
			Time = state.timeLeft > 0 and Format.time(state.timeLeft) or "",
			Coins = data and Format.commas(data.coins) or "0",
			Wins = data and data.wins or 0,
			Phase = state.phase,
		})
	end
end

local function teleportTo(player: Player, cf: CFrame)
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
	if root then root.CFrame = cf + Vector3.new(0, 4, 0) end
end

local function giveSword(player: Player)
	local char = player.Character
	if not char then return end
	local hasGold = Monetization.ownsPass(player, "GoldenSword")
	local tool = (hasGold and goldenTemplate or swordTemplate):Clone()
	tool.Parent = player.Backpack
	local hum = char:FindFirstChildOfClass("Humanoid")
	if hum then hum:EquipTool(tool) end
end

local function coins(player: Player, amount: number)
	local data = profile.get(player)
	if not data then return end
	if Monetization.ownsPass(player, "VIP2X") then amount *= 2 end
	data.coins += amount
end

local function cleanupMobs()
	for _, m in ipairs(liveMobs) do if m.Parent then m:Destroy() end end
	liveMobs = {}
end

local function endRound(victory: boolean)
	state.phase = "waiting"
	state.timeLeft = 0
	cleanupMobs()
	for pl, _ in pairs(inRound) do
		if pl.Parent then
			teleportTo(pl, lobbySpawn.CFrame)
			local data = profile.get(pl)
			if data then
				if victory and not dead[pl] then
					data.wins += 1
					coins(pl, 250)
					Remotes.fireClient(pl, "ShowResult", { title = "YOU SURVIVED!", subtitle = "All " .. TOTAL_WAVES .. " waves cleared. +250 coins", tone = "good" })
				elseif not victory then
					Remotes.fireClient(pl, "ShowResult", { title = "OVERRUN", subtitle = "The horde took wave " .. state.wave .. ". Better luck next run.", tone = "bad" })
				end
			end
		end
	end
	inRound = {}
	dead = {}
	broadcast()
end

local function spawnWave(w: number)
	local count = 1 + w + #Players:GetPlayers()
	liveMobs = {}
	for i = 1, count do
		local sp = mobSpawns[((i - 1) % #mobSpawns) + 1]
		local z = zombieTemplate:Clone()
		z.Parent = workspace
		weldModel(z)
		local root = z:FindFirstChild("HumanoidRootPart") :: BasePart
		root.CFrame = sp.CFrame
		-- scale difficulty with wave
		local hum = z:FindFirstChildOfClass("Humanoid")
		if hum then
			hum.MaxHealth = 60 + (w - 1) * 14
			hum.Health = hum.MaxHealth
			hum.WalkSpeed = 11 + math.min(8, w)
		end
		z:SetAttribute("MobDamage", 10 + w * 2)
		table.insert(liveMobs, z)
		MobAI.run(z, function(killer: Player)
			coins(killer, 15)
			local data = profile.get(killer)
			if data then data.kills += 1 end
		end)
		-- track mob deaths for wave clearing
		if hum then
			hum.Died:Connect(function()
				for idx, m in ipairs(liveMobs) do
					if m == z then table.remove(liveMobs, idx) break end
				end
				broadcast()
				if #liveMobs == 0 and state.phase == "wave" then
					nextWave()
				end
			end)
		end
		task.wait(0.15)
	end
	broadcast()
end

function nextWave()
	if state.wave >= TOTAL_WAVES then
		endRound(true)
		return
	end
	state.wave += 1
	broadcast()
	task.wait(1.2)
	spawnWave(state.wave)
end

-- players dying during a round go back to the lobby until the round resolves
local function hookDeath(player: Player)
	task.spawn(function()
		local char = player.Character
		local hum = char and char:FindFirstChildOfClass("Humanoid")
		if not hum then return end
		hum.Died:Connect(function()
			if inRound[player] and state.phase == "wave" then
				dead[player] = true
				broadcast()
				local anyAlive = false
				for pl, _ in pairs(inRound) do if not dead[pl] then anyAlive = true break end end
				if not anyAlive then endRound(false) end
			end
		end)
	end)
end

-- Revive product: only during an active wave while dead
Monetization.registerReward("Revive", function(player)
	if state.phase ~= "wave" or not inRound[player] or not dead[player] then
		error("revive only valid mid-wave when eliminated")
	end
	player:LoadCharacter()
	task.wait(0.4)
	dead[player] = false
	teleportTo(player, arenaSpots[1].CFrame)
	giveSword(player)
	broadcast()
	return true
end)
Monetization.registerReward("Coins400", function(player)
	coins(player, 400); broadcast(); return true
end)
Monetization.registerPerk("goldenSword", function() end)
Monetization.registerPerk("vipCoins", function() end)

Players.PlayerAdded:Connect(function(player)
	profile.load(player)
	local ls = Instance.new("Folder") ls.Name = "leaderstats"
	local c = Instance.new("IntValue") c.Name = "Coins" c.Value = 0 c.Parent = ls
	local w = Instance.new("IntValue") w.Name = "Wins" w.Value = 0 w.Parent = ls
	ls.Parent = player
	player.CharacterAdded:Connect(function()
		hookDeath(player)
		Monetization.applyPerksOnSpawn(player)
		if state.phase == "lobby" or state.phase == "waiting" then
			task.defer(function() teleportTo(player, lobbySpawn.CFrame) end)
		end
	end)
end)

-- master loop
task.spawn(function()
	while true do
		-- intermission
		state.phase = "lobby"
		for t = INTERMISSION, 1, -1 do
			state.timeLeft = t
			broadcast()
			task.wait(1)
		end
		-- begin round with everyone currently online
		local participants = 0
		for _, pl in ipairs(Players:GetPlayers()) do
			inRound[pl] = true
			dead[pl] = false
			participants += 1
			teleportTo(pl, arenaSpots[((participants - 1) % #arenaSpots) + 1].CFrame)
			giveSword(pl)
		end
		if participants == 0 then continue end
		state.phase = "wave"
		state.wave = 0
		state.timeLeft = 0
		broadcast()
		nextWave()
		-- wait until round resolves
		while state.phase == "wave" do task.wait(0.5) end
	end
end)

DataService.bindGlobal(true)
print("[RoundService] online — " .. TOTAL_WAVES .. " waves")
`;

  // ----- UI -----
  const chips = hudChips(p, [
    { key: "Wave", label: "Wave", color: "FF5C5C" },
    { key: "Zombies", label: "Left", color: "8BC34A" },
    { key: "Alive", label: "Alive", color: "66D1FF" },
    { key: "Coins", label: "Coins", color: "FFC24F" },
  ]);
  const rail = sideRail(p, [
    { action: "Open_Shop", text: "SHOP", color: p.uiAccent },
    { action: "Open_HowTo", text: "HELP", color: "66D1FF" },
    { action: "Open_Settings", text: "SET", color: "9AA3B8" },
  ]);
  const howTo = panelFrame(p, "HowTo", "HOW TO PLAY", [460, 240], [{
    className: "TextLabel", name: "Body",
    props: {
      posUDim2: [0, 20, 0, 14], sizeUDim2: [1, -40, 1, -28],
      text: "Survive every wave in the arena.\n\n- You get a sword on each round start\n- Kills earn coins (VIP pays 2x)\n- Eliminated? Revive with a developer product\n- Clear all waves to win",
      textColor: "C9D2E6", textSize: 16, textX: "Left", textY: "Top", wrapped: true, bgTransparency: 1, font: "SourceSans",
    },
  }]);

  const timerBanner: NodeSpec = frame("RoundTimer", {
    anchor: [0.5, 0], posUDim2: [0.5, 0, 0, 62], sizeUDim2: [0, 320, 0, 40], bg: hexS(p.uiPanel), bgTransparency: 0.15, borderSize: 0,
  }, [
    { className: "UICorner", name: "C", props: { radius: 10 } },
    { className: "TextLabel", name: "Status", props: { sizeUDim2: [1, 0, 1, 0], text: "", textColor: hexS(p.uiText), textScaled: true, textX: "Center", bgTransparency: 1, font: "SourceSansBold" } },
  ]);

  const guiTree: NodeSpec = {
    className: "ScreenGui", name: "AIGame",
    props: { resetOnSpawn: false, displayOrder: 0, ignoreInset: true, zBehavior: 1, enabled: true },
    children: [chips, rail, timerBanner, shopPanel(p, MONET), settingsPanel(p), howTo, resultScreen(p), toastArea(p)],
  };

  const hooks = `onStats = function(stats)
	local banner = GUI:FindFirstChild("RoundTimer", true)
	if banner then
		local status = banner:FindFirstChild("Status")
		if status and status:IsA("TextLabel") then
			if stats.Phase == "lobby" then
				status.Text = "Next wave in " .. (stats.Time or "") .. " — get ready!"
			elseif stats.Phase == "wave" then
				status.Text = "WAVE " .. tostring(stats.Wave) .. " — " .. tostring(stats.Zombies) .. " left"
			end
		end
	end
end
onButton = function(name) end`;

  const uiSource = uiControllerSource({ guiName: "AIGame", hooks });

  return {
    workspace: [
      folder("Environment", [
        ground(p, 0, 100, 620),
        mountainRing(p, 240, 0, 100, 12, rand),
        vegetation(p, 0, 100, 120, 240, 50, rand, intent.style === "horror" ? "pine" : "oak"),
        cityDistrict(p, -240, 40, rand, { blocks: 4, ruined: intent.style === "horror" }),
      ]),
      folder("Arena", [...arenaChildren, ...spawnPoints, ...ringPads]),
      lobby,
      spawn("SpawnLocation", { pos: [0, 121.8, 276], size: [8, 1.5, 8], color: "9AF2A0", material: "Neon", neutral: true }),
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
        { className: "ModuleScript", name: "MobAI", source: MOB_AI_MODULE },
      ]),
      { className: "ModuleScript", name: "MonetizationServer", source: MONETIZATION_SERVER },
      script("Script", "RoundService", roundService),
      script("Script", "LightingSetup", lightingSetupScript(p.atmosphere)),
      script("Script", "Main", `${GEN_HEADER}print("[Main] Survival servers up")`),
    ],
    serverStorage: [
      zombieTemplate,
      swordTool("SurvivalSword", "9AA3B8", 18),
      swordTool("GoldenSword", "FFD54A", 35),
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
      `${waveCount} escalating waves with welded NPC rigs and chase AI.`,
      "Elimination + lobby return flow; solo players auto-start rounds.",
      "Golden Sword game pass + Revive developer product fully wired.",
    ],
  };
}

function hexS(c: string): string { return c.replace("#", "").toUpperCase(); }
