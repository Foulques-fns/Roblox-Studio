import { GameBuild, BuildInput } from "./types";
import { part, folder, spawn, remote, script, model, pal, hex } from "@/lib/gen/builder";
import { ground, plaza, vegetation, mountainRing, rng, lampPost, crate, barrel } from "@/lib/gen/world";
import { hudChips, sideRail, shopPanel, settingsPanel, resultScreen, toastArea, loadingGui, panelFrame, uiControllerSource } from "@/lib/gen/ui";
import { GEN_HEADER, REMOTES_MODULE, DATA_SERVICE_MODULE, FORMAT_MODULE, lightingSetupScript } from "@/lib/luau/shared";
import { OBBY_RUNTIME } from "@/lib/luau/gamebits";
import { MONETIZATION_SERVER, shopConfigModule } from "@/lib/gen/monet";

const STAGES_BY_SCALE = { small: 10, medium: 16, large: 24 } as const;

/** Build one obby stage: start platform, obstacle set, checkpoint pad. */
export function obbyStage(specIndex: number, z: number, p: ReturnType<typeof pal>, rand: () => number): { nodes: import("@/lib/types").NodeSpec[]; length: number } {
  const nodes: import("@/lib/types").NodeSpec[] = [];
  const platColor = specIndex % 2 === 0 ? p.primary : p.secondary;
  const startW = 16;
  nodes.push(part({ name: `Stage${specIndex}_Start`, pos: [0, 0.6, z], size: [startW, 1.2, 10], color: platColor, material: "SmoothPlastic" }));
  nodes.push(part({ name: `Stage${specIndex}_Trim`, pos: [0, 1.3, z], size: [startW + 1, 0.25, 10.8], color: p.accent, material: "Neon", castShadow: false, canCollide: false }));

  // Progression of obstacle archetypes with difficulty ramp
  const kind = specIndex % 5;
  let cursor = z - 8;
  const gap = Math.min(7 + specIndex * 0.35, 11); // jump gaps widen with stage index

  if (kind === 0) {
    // classic gap jumps
    for (let i = 0; i < 3; i++) {
      cursor -= gap;
      nodes.push(part({ name: "JumpPad", pos: [(i % 2 === 0 ? -1 : 1) * (2 + specIndex * 0.12), 0.6, cursor], size: [6, 1.2, 6], color: "FFFFFF", material: "SmoothPlastic" }));
    }
  } else if (kind === 1) {
    // lava strips with safe islands
    cursor -= 4;
    nodes.push(part({ name: "KillBrick", pos: [0, 0.5, cursor - 6], size: [14, 1, 18], color: "E03C31", material: "Neon", canCollide: true }));
    for (let i = 0; i < 3; i++) {
      nodes.push(part({ name: "SafeIsle", pos: [i % 2 === 0 ? -3.4 : 3.4, 1.35, cursor - 3 - i * 6], size: [4.4, 1, 3.6], color: "39D98A", material: "Grass" }));
    }
    cursor -= 16;
  } else if (kind === 2) {
    // narrow beams
    for (let i = 0; i < 2; i++) {
      cursor -= 7;
      nodes.push(part({ name: "Beam", pos: [0, 0.6, cursor], size: [1.4, 1.2, 12], color: p.wood, material: "Wood", rot: [0, rand() < 0.5 ? 8 : -8, 0] }));
    }
  } else if (kind === 3) {
    // fading platforms
    for (let i = 0; i < 3; i++) {
      cursor -= 8;
      const fade = part({ name: "Fader", pos: [(i - 1) * 4, 0.6, cursor], size: [5, 1.2, 5], color: "B7C4FF", material: "Glass", transparency: 0.1 });
      fade.props = { ...fade.props, attr: { FadeTime: Math.max(0.4, 1.2 - specIndex * 0.04) } };
      nodes.push(fade);
    }
  } else {
    // moving platform ride over void
    cursor -= 6;
    const mover = part({ name: "Mover", pos: [0, 0.6, cursor], size: [6, 1, 6], color: "FFC24F", material: "SmoothPlastic" });
    mover.props = { ...mover.props, attr: { MoveAxis: "1,0,0", MoveDist: 12, MoveSpeed: 2.6 } };
    nodes.push(mover);
    cursor -= 12;
    nodes.push(part({ name: "Landing", pos: [0, 0.6, cursor], size: [7, 1.2, 7], color: "FFFFFF", material: "SmoothPlastic" }));
  }
  cursor -= 8;

  // Checkpoint pad (real SpawnLocation; StageService tracks progress)
  nodes.push(spawn(`Checkpoint_${specIndex}`, {
    pos: [0, 1.0, cursor],
    size: [8, 2, 8],
    color: "39D98A",
    material: "Neon",
    neutral: true,
    attr: { Stage: specIndex },
  }));
  nodes.push(part({ name: "CheckpointPad_" + specIndex, pos: [0, 0.6, cursor], size: [14, 1.2, 14], color: "1E2430", material: "SmoothPlastic" }));
  return { nodes, length: z - cursor + 6 };
}

export function buildObby({ intent, seed }: BuildInput): GameBuild {
  const p = pal(intent.style);
  const rand = rng(seed + ":obby");
  const stageCount = STAGES_BY_SCALE[intent.scale];

  // ----- World -----
  const courseChildren: import("@/lib/types").NodeSpec[] = [];
  let z = -30;
  for (let s = 1; s <= stageCount; s++) {
    const { nodes, length } = obbyStage(s, z, p, rand);
    courseChildren.push(...nodes);
    z -= length + 10;
  }
  const endZ = z - 20;
  // Winner area
  courseChildren.push(part({ name: "WinnerPad", pos: [0, 0.6, endZ], size: [24, 1.2, 24], color: "FFD54A", material: "SmoothPlastic" }));
  courseChildren.push(part({
    name: "Trophy", pos: [0, 4.2, endZ - 6], size: [4, 6, 4], color: "FFD54A", material: "Metal", shape: "Cylinder",
    emitter: { rate: 24, lifetime: [1, 2], speed: [8, 14], size: [[0, 0.8], [1, 0]], transparency: [[0, 0], [1, 1]], color: [[0, "FFD54A"], [1, "FF8A3D"]], spread: [360, 60], lightEmission: 0.8 },
  }));

  const world = folder("Environment", [
    ground(p, 0, (z - endZ) / 2, Math.max(480, Math.abs(endZ) * 2 + 260)),
    mountainRing(p, Math.max(150, Math.abs(endZ) / 2 + 80), 0, endZ / 2, 10, rand),
    vegetation(p, 0, endZ / 2, 40, Math.max(160, Math.abs(endZ) / 2 + 60), 40, rand, intent.style === "scifi" ? "pine" : "oak"),
  ]);

  const spawnPlaza = plaza(p, 0, 0, 24, rand);

  // ----- Scripts -----
  const stageService = `${GEN_HEADER}
-- StageService: checkpoint progression + leaderstats + persistence.
-- Players respawn at their highest unlocked checkpoint.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerScriptService = game:GetService("ServerScriptService")

local Remotes = require(ReplicatedStorage.Modules.RemoteService)
local DataService = require(ServerScriptService.Modules.DataService)
local Monetization = require(ServerScriptService.MonetizationServer)
local Format = require(ReplicatedStorage.Modules.Format)

local profile = DataService.store("ObbyProfile", { stage = 0, coins = 0, wins = 0, deaths = 0 })
local COINS_PER_STAGE = 25

local checkpoints: {[number]: SpawnLocation} = {}
do
	local course = workspace:WaitForChild("Course", 30)
	assert(course, "[StageService] Course missing")
	for _, d in ipairs(course:GetDescendants()) do
		if d:IsA("SpawnLocation") and d.Name:match("^Checkpoint_") then
			local idx = tonumber(d.Name:match("Checkpoint_(%d+)"))
			if idx then checkpoints[idx] = d end
		end
	end
end
local maxStage = 0
for idx in pairs(checkpoints) do if idx > maxStage then maxStage = idx end end

local function pushStats(player: Player, data: any)
	Remotes.fireClient(player, "UpdateStats", {
		Stage = data.stage,
		Wins = data.wins,
		Coins = Format.commas(data.coins),
	})
end

local function awardCoins(player: Player, data: any, amount: number)
	local mult = Monetization.ownsPass(player, "VIPDouble") and 2 or 1
	data.coins += amount * mult
end

local function hookCheckpointTouched(spawnPoint: SpawnLocation, idx: number)
	local debounce: {[Player]: number} = {}
	spawnPoint.Touched:Connect(function(hit)
		local char = hit:FindFirstAncestorOfClass("Model")
		local player = char and Players:GetPlayerFromCharacter(char)
		if not player then return end
		local now = os.clock()
		if debounce[player] and now - debounce[player] < 2 then return end
		debounce[player] = now
		local data = profile.get(player)
		if not data then return end
		if idx > data.stage then
			data.stage = idx
			awardCoins(player, data, COINS_PER_STAGE + idx * 2)
			pushStats(player, data)
			Remotes.fireClient(player, "Notify", { title = "Checkpoint " .. idx, body = "+" .. tostring((COINS_PER_STAGE + idx * 2) * (Monetization.ownsPass(player, "VIPDouble") and 2 or 1)) .. " coins", tone = "good" })
		end
	end)
end
for idx, cp in pairs(checkpoints) do hookCheckpointTouched(cp, idx) end

-- Winner detection
do
	local winnerPad = workspace.Course:WaitForChild("WinnerPad", 30)
	local done: {[Player]: number} = {}
	winnerPad.Touched:Connect(function(hit)
		local char = hit:FindFirstAncestorOfClass("Model")
		local player = char and Players:GetPlayerFromCharacter(char)
		if not player then return end
		local now = os.clock()
		if done[player] and now - done[player] < 10 then return end
		done[player] = now
		local data = profile.get(player)
		if not data then return end
		data.wins += 1
		awardCoins(player, data, 500)
		pushStats(player, data)
		Remotes.fireClient(player, "ShowResult", { title = "YOU ESCAPED!", subtitle = "Stage " .. data.stage .. " cleared. +500 coins!", tone = "good" })
	end)
end

local function spawnAtStage(player: Player, stage: number)
	local target = stage > 0 and checkpoints[math.min(stage, maxStage)] or workspace:FindFirstChildOfClass("SpawnLocation")
	if target and player.Character then
		local root = player.Character:FindFirstChild("HumanoidRootPart")
		if root then root.CFrame = target.CFrame + Vector3.new(0, 6, 0) end
	end
end

Players.PlayerAdded:Connect(function(player)
	local data = profile.load(player)
	local ls = Instance.new("Folder")
	ls.Name = "leaderstats"
	local coins = Instance.new("IntValue") coins.Name = "Coins" coins.Value = data.coins coins.Parent = ls
	local wins = Instance.new("IntValue") wins.Name = "Wins" wins.Value = data.wins wins.Parent = ls
	ls.Parent = player

	player.CharacterAdded:Connect(function()
		local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
		if hum then
			hum.Died:Connect(function()
				data.deaths += 1
			end)
		end
		task.defer(function() spawnAtStage(player, data.stage) end)
		Monetization.applyPerksOnSpawn(player)
	end)
	pushStats(player, data)
end)

-- Skip Stage developer product reward
Monetization.registerReward("SkipStage", function(player)
	local data = profile.get(player)
	if not data then error("no profile") end
	if data.stage >= maxStage then error("already at final stage") end
	data.stage += 1
	pushStats(player, data)
	spawnAtStage(player, data.stage)
	return true
end)
Monetization.registerReward("Coins500", function(player)
	local data = profile.get(player)
	if not data then error("no profile") end
	data.coins += 500
	pushStats(player, data)
	return true
end)
Monetization.registerPerk("vipTrail", function(player, active)
	local char = player.Character
	if not char then return end
	local root = char:FindFirstChild("HumanoidRootPart")
	if not root then return end
	local existing = root:FindFirstChild("VIPTrail")
	if existing then existing:Destroy() end
	if active then
		local a0 = Instance.new("Attachment") a0.Name = "VIPTrail" a0.Position = Vector3.new(0, 2, 0) a0.Parent = root
		local emitter = Instance.new("ParticleEmitter")
		emitter.Rate = 12
		emitter.Lifetime = NumberRange.new(0.8, 1.4)
		emitter.Speed = NumberRange.new(0.5, 1.5)
		emitter.Size = NumberSequence.new(0.7, 0)
		emitter.Color = ColorSequence.new(Color3.fromRGB(255, 213, 74))
		emitter.LightEmission = 0.8
		emitter.Parent = a0
	end
end)

-- Keep leaderstats IntValues in sync with the profile
task.spawn(function()
	while true do
		task.wait(5)
		for _, player in ipairs(Players:GetPlayers()) do
			local data = profile.get(player)
			local ls = player:FindFirstChild("leaderstats")
			if data and ls then
				local c = ls:FindFirstChild("Coins")
				local w = ls:FindFirstChild("Wins")
				if c and c:IsA("IntValue") then c.Value = data.coins end
				if w and w:IsA("IntValue") then w.Value = data.wins end
			end
		end
	end
end)

DataService.bindGlobal(true)
print("[StageService] online — " .. tostring(maxStage) .. " checkpoints")
`;

  const mainServer = `${GEN_HEADER}
-- Main.server: boots systems in dependency order.
local ServerScriptService = game:GetService("ServerScriptService")
require(ServerScriptService.Modules.RigAssembler) -- no-op helper module (welds rigs if any)
print("[Main] Obby servers up")
`;

  // ----- UI -----
  const chips = hudChips(p, [
    { key: "Stage", label: "Stage", color: "4ADE80" },
    { key: "Wins", label: "Wins", color: "FFD54A" },
    { key: "Coins", label: "Coins", color: "FFC24F" },
  ]);
  const rail = sideRail(p, [
    { action: "Open_Shop", text: "SHOP", color: p.uiAccent },
    { action: "Open_HowTo", text: "HELP", color: "#66D1FF".replace("#", "") },
    { action: "Open_Settings", text: "SET", color: "#9AA3B8" },
  ]);
  const howTo = panelFrame(p, "HowTo", "HOW TO PLAY", [460, 240], [
    {
      className: "TextLabel", name: "Body",
      props: {
        posUDim2: [0, 20, 0, 14], sizeUDim2: [1, -40, 1, -28],
        text: "Reach the end of the course.\n\n- Step on green pads to save checkpoints\n- Lava and red bricks reset you\n- Blue glass fades, yellow platforms move\n- VIP pays 2x coins forever",
        textColor: "C9D2E6", textSize: 16, textX: "Left", textY: "Top", wrapped: true, bgTransparency: 1, font: "SourceSans",
      },
    },
  ]);
  const guiTree = {
    className: "ScreenGui",
    name: "AIGame",
    props: { resetOnSpawn: false, displayOrder: 0, ignoreInset: true, zBehavior: 1, enabled: true },
    children: [chips, rail, shopPanel(p, MONET), settingsPanel(p), howTo, resultScreen(p), toastArea(p)],
  } as import("@/lib/types").NodeSpec;

  const uiSource = uiControllerSource({
    guiName: "AIGame",
    hooks: `onStats = function(stats) end
onButton = function(name) end`,
  });

  const music = {
    className: "Sound", name: "Music",
    props: { soundId: "", volume: 0.35, looped: true, playing: false, attr: { IsMusic: true, BaseVolume: 0.35 } },
  } as import("@/lib/types").NodeSpec;

  const notes = [
    `${stageCount} handcrafted stages with 5 rotating obstacle archetypes (gap jumps, lava strips, beams, fading glass, moving platforms).`,
    "Checkpoint system persists to DataStore; players respawn at their best stage.",
    "Monetization: 2 Developer Products (Skip Stage, Coins) + VIP pass (2x coins, golden trail).",
  ];

  return {
    workspace: [
      world,
      spawnPlaza,
      folder("Course", courseChildren),
      spawn("SpawnLocation", { pos: [0, 0.75, 6], size: [8, 1.5, 8], color: "9AF2A0", material: "Neon", neutral: true }),
      model("Ambient", [lampPost(p, 14, 14), lampPost(p, -14, 14), crate(p, 20, -6), barrel(p, -20, -8)]),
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
        { className: "ModuleScript", name: "RigAssembler", source: "return true -- no rigs in this genre" },
      ]),
      { className: "ModuleScript", name: "MonetizationServer", source: MONETIZATION_SERVER },
      script("Script", "StageService", stageService),
      script("Script", "ObbyRuntime", OBBY_RUNTIME),
      script("Script", "LightingSetup", lightingSetupScript(p.atmosphere)),
      script("Script", "Main", mainServer),
    ],
    serverStorage: [],
    starterPlayer: [script("LocalScript", "UIController", uiSource)],
    starterGui: [guiTree, loadingGui(p, intent.title)],
    soundService: [folder("SoundBank", [music,
      { className: "Sound", name: "Click", props: { soundId: "rbxasset://sounds/electronicpingshort.wav", volume: 0.4, looped: false, playing: false } },
      { className: "Sound", name: "Death", props: { soundId: "rbxasset://sounds/uuhhh.mp3", volume: 0.6, looped: false, playing: false } },
    ])],
    lighting: [],
    monetization: MONET,
    notes,
  };
}

const MONET: import("@/lib/gen/monet").MonetizationSpec = {
  products: [
    { key: "SkipStage", name: "Skip Stage", description: "Advance to your next checkpoint instantly.", price: 49, kind: "consumable", payload: {} },
    { key: "Coins500", name: "500 Coins", description: "A pouch of 500 coins.", price: 99, kind: "currency", payload: { currency: "Coins", amount: 500 } },
  ],
  passes: [
    { key: "VIPDouble", name: "VIP", description: "2x coins forever + golden trail.", price: 299, perk: "vipTrail" },
  ],
};

void hex;
