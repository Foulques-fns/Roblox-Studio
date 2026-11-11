import { GameBuild, BuildInput } from "./types";
import { part, folder, spawn, remote, script, model, pal, frame } from "@/lib/gen/builder";
import { ground, rng, billboardText, vegetation, mountainRing, lampPost } from "@/lib/gen/world";
import { cityDistrict } from "@/lib/gen/city";
import { hudChips, sideRail, shopPanel, settingsPanel, resultScreen, toastArea, loadingGui, panelFrame, uiControllerSource } from "@/lib/gen/ui";
import { GEN_HEADER, REMOTES_MODULE, DATA_SERVICE_MODULE, FORMAT_MODULE, lightingSetupScript } from "@/lib/luau/shared";
import { MONETIZATION_SERVER, shopConfigModule, type MonetizationSpec } from "@/lib/gen/monet";
import type { NodeSpec, Vec3 } from "@/lib/types";

const MONET: MonetizationSpec = {
  products: [
    { key: "Coins500", name: "500 Coins", description: "Fuel fund: 500 coins.", price: 49, kind: "currency", payload: { currency: "Coins", amount: 500 } },
    { key: "Turbo", name: "Turbo (1 race)", description: "Your next kart gets +40% top speed.", price: 79, kind: "boost", payload: { races: 1 } },
  ],
  passes: [
    { key: "VIP2X", name: "VIP", description: "2x lap coins, forever.", price: 299, perk: "vipCoins" },
    { key: "GoldKart", name: "Golden Kart", description: "Gold bodywork + permanently higher top speed.", price: 499, perk: "goldKart" },
  ],
};

const LAPS = { small: 2, medium: 3, large: 4 } as const;
const A = 120; // ellipse radii
const B = 84;
const SEGMENTS = 14;

export function buildRacing({ intent, seed }: BuildInput): GameBuild {
  const p = pal(intent.style);
  const rand = rng(seed + ":race");
  const laps = LAPS[intent.scale];

  const ring = (t: number): Vec3 => [Math.cos(t) * A, 0, -20 + Math.sin(t) * B];

  // ----- Track ring -----
  const trackParts: NodeSpec[] = [];
  for (let i = 0; i < SEGMENTS; i++) {
    const t1 = (i / SEGMENTS) * Math.PI * 2;
    const t2 = ((i + 1) / SEGMENTS) * Math.PI * 2;
    const [x1, , z1] = ring(t1);
    const [x2, , z2] = ring(t2);
    const len = Math.hypot(x2 - x1, z2 - z1) + 2;
    const yaw = (Math.atan2(x2 - x1, z2 - z1) * 180) / Math.PI;
    const mid: Vec3 = [(x1 + x2) / 2, 0.16, (z1 + z2) / 2];
    trackParts.push(part({ name: "Track", pos: mid, size: [18, 0.32, len], color: "262B33", material: "Asphalt", rot: [0, yaw, 0], castShadow: false }));
    // edge kerbs (red/white alternating)
    for (const side of [-1, 1]) {
      trackParts.push(part({
        name: "Kerb",
        pos: [(x1 + x2) / 2 + Math.cos((yaw * Math.PI) / 180) * side * 9.6, 0.34, (z1 + z2) / 2 - Math.sin((yaw * Math.PI) / 180) * side * 9.6],
        size: [1.2, 0.36, len],
        color: i % 2 === 0 ? "D64545" : "F0F2F5",
        material: "SmoothPlastic",
        rot: [0, yaw, 0],
        castShadow: false,
      }));
    }
  }

  // Start/finish gantry at ring point t=0 (x=A, z=-20)
  const startPos = ring(0);
  trackParts.push(part({ name: "GantryL", pos: [startPos[0], 6, startPos[2] + 10], size: [1.6, 12, 1.6], color: "F0F2F5", material: "Metal" }));
  trackParts.push(part({ name: "GantryR", pos: [startPos[0], 6, startPos[2] - 10], size: [1.6, 12, 1.6], color: "F0F2F5", material: "Metal" }));
  trackParts.push(part({ name: "GantryTop", pos: [startPos[0], 12.6, startPos[2]], size: [1.6, 1.6, 24], color: p.primary, material: "Metal", children: [billboardText("START / FINISH", "FFFFFF")] }));
  trackParts.push(part({ name: "StartLine", pos: [startPos[0], 0.4, startPos[2]], size: [2.4, 0.3, 18], color: "FFFFFF", material: "SmoothPlastic", rot: [0, 90, 0], castShadow: false }));

  // Numbered checkpoints along the ring
  const checkpoints: NodeSpec[] = [];
  const cpIdx = [1, 3, 5, 7, 9, 11];
  cpIdx.forEach((segI, n) => {
    const t = ((segI + 0.5) / SEGMENTS) * Math.PI * 2;
    const [x, , z] = ring(t);
    const cp = part({
      name: "Checkpoint_" + (n + 1),
      pos: [x, 5, z],
      size: [16, 10, 1],
      color: "66D1FF",
      material: "Neon",
      transparency: 0.55,
      canCollide: false,
      castShadow: false,
      rot: [0, (t * 180) / Math.PI + 90, 0],
      children: [billboardText("CHECKPOINT " + (n + 1), "66D1FF")],
      attr: { Index: n + 1 },
    });
    checkpoints.push(cp);
  });

  // Kart stands / spawn pads beside start
  const stands: NodeSpec[] = [];
  for (let i = 0; i < 4; i++) {
    stands.push(model("KartPad" + (i + 1), [
      part({ name: "Pad", pos: [150, 0.5, -40 + i * 14], size: [10, 1, 10], color: "FFC24F", material: "Neon", children: [billboardText("KART SPAWNER", "FFC24F")] }),
    ]));
  }

  // Bleachers
  const bleacherRows: NodeSpec[] = [];
  for (let r = 0; r < 4; r++) {
    bleacherRows.push(part({ name: "Row" + r, pos: [-40, 1 + r * 1.6, -130 - r * 3], size: [60, 1.2, 3], color: r % 2 === 0 ? "3A4150" : "2E3440", material: "Metal" }));
  }

  // Kart template (VehicleSeat assembly, welded by RaceService)
  const kart: NodeSpec = {
    className: "Model", name: "Kart",
    props: {},
    children: [
      { className: "VehicleSeat", name: "Seat", props: { pos: [0, 1.6, 0], size: [2, 1.2, 2], color: "22262F", material: "SmoothPlastic", anchored: false, canCollide: false, maxSpeed: 60, torque: 22, turnSpeed: 1.2 } },
      part({ name: "Chassis", pos: [0, 1.1, 0], size: [4.4, 0.8, 6], color: p.primary, material: "SmoothPlastic", anchored: false, canCollide: false }),
      part({ name: "WheelFL", pos: [-2.2, 0.9, -1.9], size: [1.8, 1.8, 1], color: "12141C", material: "Plastic", shape: "Cylinder", rot: [0, 0, 90], anchored: false }),
      part({ name: "WheelFR", pos: [2.2, 0.9, -1.9], size: [1.8, 1.8, 1], color: "12141C", material: "Plastic", shape: "Cylinder", rot: [0, 0, 90], anchored: false }),
      part({ name: "WheelBL", pos: [-2.2, 0.9, 1.9], size: [1.8, 1.8, 1], color: "12141C", material: "Plastic", shape: "Cylinder", rot: [0, 0, 90], anchored: false }),
      part({ name: "WheelBR", pos: [2.2, 0.9, 1.9], size: [1.8, 1.8, 1], color: "12141C", material: "Plastic", shape: "Cylinder", rot: [0, 0, 90], anchored: false }),
      part({ name: "Nose", pos: [0, 1.2, -3.2], size: [2.6, 0.5, 1.2], color: p.accent, material: "Neon", anchored: false, canCollide: false, light: { className: "SpotLight", brightness: 2, range: 24, color: "BFE8FF", angle: 60, face: 5 } }),
      part({ name: "Spoiler", pos: [0, 2.4, 2.8], size: [4, 0.4, 1], color: p.primary, material: "Metal", anchored: false, canCollide: false }),
    ],
  };

  const raceService = `${GEN_HEADER}
-- RaceService: kart spawning, checkpoints, laps, timing. Server authoritative.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerScriptService = game:GetService("ServerScriptService")
local ServerStorage = game:GetService("ServerStorage")

local Remotes = require(ReplicatedStorage.Modules.RemoteService)
local DataService = require(ServerScriptService.Modules.DataService)
local Monetization = require(ServerScriptService.MonetizationServer)
local Format = require(ReplicatedStorage.Modules.Format)

local LAPS = ${laps}
local CHECKPOINTS = ${cpIdx.length}

local profile = DataService.store("RaceProfile", { coins = 0, races = 0, best = 0 })
local coinsNow: {[Player]: number} = {}
local kartByPlayer: {[Player]: Model} = {}
local race: {[Player]: {started: number, lap: number, nextCp: number, running: boolean}} = {}
local turbo: {[Player]: number} = {}

local kartTemplate = ServerStorage:WaitForChild("Kart")

local function weldKart(m: Model)
	local seat = m:FindFirstChild("Seat") :: VehicleSeat
	for _, d in ipairs(m:GetDescendants()) do
		if d:IsA("BasePart") and d ~= seat then
			local w = Instance.new("WeldConstraint")
			w.Part0 = seat w.Part1 = d w.Parent = seat
			d.Anchored = false
		end
	end
	seat.Anchored = false
end

local function pushStats(player: Player)
	local data = profile.get(player)
	local r = race[player]
	Remotes.fireClient(player, "UpdateStats", {
		Coins = Format.commas(coinsNow[player] or 0),
		Lap = r and r.running and (r.lap .. "/" .. LAPS) or "—",
		Best = data and data.best > 0 and Format.time(data.best / 1000) or "—",
		Time = r and r.running and Format.time((os.clock() - r.started)) or "",
	})
end

local function addCoins(player: Player, amount: number)
	if Monetization.ownsPass(player, "VIP2X") then amount *= 2 end
	coinsNow[player] = (coinsNow[player] or 0) + amount
	local data = profile.get(player)
	if data then data.coins += amount end
	pushStats(player)
end

-- Kart spawn pads
local padsFolder = workspace:WaitForChild("KartPads")
for _, padModel in ipairs(padsFolder:GetChildren()) do
	local pad = padModel:FindFirstChild("Pad")
	if pad and pad:IsA("BasePart") then
		local busy = false
		pad.Touched:Connect(function(hit)
			local char = hit:FindFirstAncestorOfClass("Model")
			local player = char and Players:GetPlayerFromCharacter(char)
			if not player or busy then return end
			if kartByPlayer[player] and kartByPlayer[player].Parent then return end
			busy = true
			task.delay(0.8, function() busy = false end)
			local kart = kartTemplate:Clone()
			kart.Parent = workspace
			weldKart(kart)
			local seat = kart:FindFirstChild("Seat") :: VehicleSeat
			local boost = 1
			if Monetization.ownsPass(player, "GoldKart") then
				boost = 1.25
				local chassis = kart:FindFirstChild("Chassis") :: BasePart
				if chassis then chassis.Color = Color3.fromRGB(255, 213, 74) end
			end
			if turbo[player] and turbo[player] > 0 then boost *= 1.4 end
			seat.MaxSpeed = 60 * boost
			kart:PivotTo(pad.CFrame + Vector3.new(0, 3, 0))
			kartByPlayer[player] = kart
			-- teleport player into seat
			local root = char:FindFirstChild("HumanoidRootPart") :: BasePart
			if root then root.CFrame = seat.CFrame + Vector3.new(0, 2, 0) end
			Remotes.fireClient(player, "Notify", { title = "Kart ready", body = "Cross the START gate to begin timing.", tone = "good" })
		end)
	end
end

-- Race trigger: start gate
local startGate = workspace.Track:WaitForChild("StartLine")
local gateBusy: {[Player]: number} = {}
startGate.Touched:Connect(function(hit)
	local seat = hit:FindFirstAncestorOfClass("VehicleSeat")
	if not seat then return end
	local kart = seat:FindFirstAncestorOfClass("Model")
	for player, k in pairs(kartByPlayer) do
		if k == kart then
			local now = os.clock()
			if gateBusy[player] and now - gateBusy[player] < 3 then return end
			gateBusy[player] = now
			race[player] = { started = now, lap = 1, nextCp = 1, running = true }
			pushStats(player)
			Remotes.fireClient(player, "Notify", { title = "GO!", body = "Hit every checkpoint in order.", tone = "good" })
		end
	end
end)

-- Checkpoints
local gates = workspace:WaitForChild("Checkpoints")
for _, gate in ipairs(gates:GetChildren()) do
	if gate:IsA("BasePart") then
		gate.Touched:Connect(function(hit)
			local seat = hit:FindFirstAncestorOfClass("VehicleSeat")
			if not seat then return end
			local kart = seat:FindFirstAncestorOfClass("Model")
			for player, k in pairs(kartByPlayer) do
				if k ~= kart then continue end
				local r = race[player]
				if not r or not r.running then return end
				local idx = gate:GetAttribute("Index") or 0
				if idx == r.nextCp then
					r.nextCp += 1
					Remotes.fireClient(player, "Notify", { title = "Checkpoint " .. idx .. "/" .. CHECKPOINTS, body = "", tone = "good" })
					if r.nextCp > CHECKPOINTS then
						-- lap complete when crossing start again — handled there via lastCp flag
						r.nextCp = 1
						r.lap += 1
						addCoins(player, 75)
						if r.lap > LAPS then
							r.running = false
							local data = profile.get(player)
							local ms = math.floor((os.clock() - r.started) * 1000)
							if data then
								data.races += 1
								if data.best == 0 or ms < data.best then data.best = ms end
							end
							addCoins(player, 300)
							Remotes.fireClient(player, "ShowResult", { title = "RACE COMPLETE", subtitle = "Time: " .. Format.time(ms / 1000) .. " — +300 coins", tone = "good" })
							pushStats(player)
							if turbo[player] and turbo[player] > 0 then turbo[player] -= 1 end
						else
							Remotes.fireClient(player, "Notify", { title = "LAP " .. (r.lap - 1) .. " DONE", body = "+75 coins — " .. (LAPS - r.lap + 1) .. " to go", tone = "good" })
							pushStats(player)
						end
					end
				elseif idx > r.nextCp then
					Remotes.fireClient(player, "Notify", { title = "Wrong way!", body = "Find checkpoint " .. r.nextCp .. " first.", tone = "bad" })
				end
			end
		end)
	end
end

Monetization.registerReward("Coins500", function(player)
	addCoins(player, 500); return true
end)
Monetization.registerReward("Turbo", function(player)
	turbo[player] = (turbo[player] or 0) + 1
	return true
end)
Monetization.registerPerk("goldKart", function() end)
Monetization.registerPerk("vipCoins", function() end)

Players.PlayerAdded:Connect(function(player)
	profile.load(player)
	coinsNow[player] = profile.get(player).coins
	local ls = Instance.new("Folder") ls.Name = "leaderstats"
	local c = Instance.new("IntValue") c.Name = "Coins" c.Value = coinsNow[player] c.Parent = ls
	ls.Parent = player
	player.CharacterAdded:Connect(function() Monetization.applyPerksOnSpawn(player) end)
	pushStats(player)
end)

-- keep leaderstats + live timer fresh
task.spawn(function()
	while true do
		task.wait(1)
		for _, player in ipairs(Players:GetPlayers()) do
			local ls = player:FindFirstChild("leaderstats")
			local c = ls and ls:FindFirstChild("Cash") or ls and ls:FindFirstChild("Coins")
			if c and c:IsA("IntValue") then c.Value = math.floor(coinsNow[player] or 0) end
			pushStats(player)
		end
	end
end)

DataService.bindGlobal(true)
print("[RaceService] online — " .. LAPS .. " laps per race")
`;

  // ----- UI -----
  const chips = hudChips(p, [
    { key: "Lap", label: "Lap", color: "66D1FF" },
    { key: "Time", label: "Time", color: "FFD54A" },
    { key: "Best", label: "Best", color: "4ADE80" },
    { key: "Coins", label: "Coins", color: "FFC24F" },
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
      text: "Step on a gold pad to spawn your kart, then sit to drive.\n\n- Cross START to begin timing\n- Hit checkpoints in order\n- Complete all laps to finish\n- Best time is saved forever",
      textColor: "C9D2E6", textSize: 16, textX: "Left", textY: "Top", wrapped: true, bgTransparency: 1, font: "SourceSans",
    },
  }]);

  const guiTree: NodeSpec = {
    className: "ScreenGui", name: "AIGame",
    props: { resetOnSpawn: false, displayOrder: 0, ignoreInset: true, zBehavior: 1, enabled: true },
    children: [chips, rail, shopPanel(p, MONET), settingsPanel(p), howTo, resultScreen(p), toastArea(p)],
  };
  const uiSource = uiControllerSource({ guiName: "AIGame", hooks: `onStats = function(stats) end\nonButton = function(name) end` });

  return {
    workspace: [
      folder("Environment", [
        ground(p, 0, -20, 620),
        mountainRing(p, 250, 0, -20, 12, rand),
        vegetation(p, 0, -20, 150, 260, 60, rand, "oak"),
        model("Bleachers", bleacherRows),
        lampPost(p, 140, -30), lampPost(p, 140, 0), lampPost(p, -150, -10), lampPost(p, 0, -130),
        cityDistrict(p, 0, 220, rand, { blocks: 4 }),
      ]),
      folder("Track", trackParts),
      folder("Checkpoints", checkpoints),
      folder("KartPads", stands),
      spawn("SpawnLocation", { pos: [150, 0.75, 12], size: [8, 1.5, 8], color: "9AF2A0", material: "Neon", neutral: true }),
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
      script("Script", "RaceService", raceService),
      script("Script", "LightingSetup", lightingSetupScript(p.atmosphere)),
      script("Script", "Main", `${GEN_HEADER}print("[Main] Racing servers up")`),
    ],
    serverStorage: [kart],
    starterPlayer: [script("LocalScript", "UIController", uiSource)],
    starterGui: [guiTree, loadingGui(p, intent.title)],
    soundService: [folder("SoundBank", [
      { className: "Sound", name: "Music", props: { soundId: "", volume: 0.35, looped: true, playing: false, attr: { IsMusic: true, BaseVolume: 0.35 } } },
      { className: "Sound", name: "Click", props: { soundId: "rbxasset://sounds/electronicpingshort.wav", volume: 0.4, looped: false, playing: false } },
    ])],
    lighting: [],
    monetization: MONET,
    notes: [
      `${SEGMENTS}-segment ring circuit with ${cpIdx.length} ordered checkpoints and ${laps} laps per race.`,
      "VehicleSeat karts spawn from pads and are welded at runtime; Gold Kart pass changes body + top speed.",
      "Best lap times persist via DataStore profile.",
    ],
  };
}
