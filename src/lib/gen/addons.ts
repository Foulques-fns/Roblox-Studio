// Feature add-ons composed by the AI when the brief mentions them explicitly,
// regardless of genre: vehicles, day/night cycle, loot pickups, missions, teams.
import { part, model, billboardlessText, type Palette } from "@/lib/gen/addonsUtil";
import { GEN_HEADER } from "@/lib/luau/shared";
import { cityDistrict } from "@/lib/gen/city";
import { rng as makeRng } from "@/lib/gen/world";
import type { NodeSpec } from "@/lib/types";

export interface AddonPack {
  workspace: NodeSpec[];
  server: NodeSpec[];
  serverStorage: NodeSpec[];
  replicated: NodeSpec[];
  notes: string[];
}

export function kartTemplate(primary: string, accent: string): NodeSpec {
  return {
    className: "Model", name: "AddonKart", props: {},
    children: [
      { className: "VehicleSeat", name: "Seat", props: { pos: [0, 1.6, 0], size: [2, 1.2, 2], color: "22262F", material: "SmoothPlastic", anchored: false, canCollide: false, maxSpeed: 55, torque: 22, turnSpeed: 1.2 } },
      part({ name: "Chassis", pos: [0, 1.1, 0], size: [4.4, 0.8, 6], color: primary, material: "SmoothPlastic", anchored: false, canCollide: false }),
      part({ name: "WheelFL", pos: [-2.2, 0.9, -1.9], size: [1.8, 1.8, 1], color: "12141C", material: "Plastic", shape: "Cylinder", rot: [0, 0, 90], anchored: false }),
      part({ name: "WheelFR", pos: [2.2, 0.9, -1.9], size: [1.8, 1.8, 1], color: "12141C", material: "Plastic", shape: "Cylinder", rot: [0, 0, 90], anchored: false }),
      part({ name: "WheelBL", pos: [-2.2, 0.9, 1.9], size: [1.8, 1.8, 1], color: "12141C", material: "Plastic", shape: "Cylinder", rot: [0, 0, 90], anchored: false }),
      part({ name: "WheelBR", pos: [2.2, 0.9, 1.9], size: [1.8, 1.8, 1], color: "12141C", material: "Plastic", shape: "Cylinder", rot: [0, 0, 90], anchored: false }),
      part({ name: "Stripe", pos: [0, 1.55, -0.5], size: [4.5, 0.15, 1.4], color: accent, material: "Neon", anchored: false, canCollide: false, castShadow: false }),
    ],
  };
}

export function vehiclesAddon(p: Palette): AddonPack {
  const pads: NodeSpec[] = [];
  for (let i = 0; i < 3; i++) {
    pads.push(model("KartPad" + (i + 1), [
      part({
        name: "Pad", pos: [60 + i * 14, 0.5, 60], size: [10, 1, 10], color: "FFC24F", material: "Neon",
        children: [billboardlessText("VEHICLE", "FFC24F")],
      }),
    ]));
  }
  return {
    workspace: [{ className: "Folder", name: "KartPads", children: pads }],
    serverStorage: [kartTemplate(p.primary, p.accent)],
    replicated: [],
    server: [{
      className: "Script", name: "KartService",
      source: `${GEN_HEADER}
-- KartService: spawner paddles for free-drive vehicles (welded at runtime).
local Players = game:GetService("Players")
local ServerStorage = game:GetService("ServerStorage")
local kartTemplate = ServerStorage:WaitForChild("AddonKart")
local byPlayer = {}

local function weldKart(m)
	local seat = m:FindFirstChild("Seat")
	for _, d in ipairs(m:GetDescendants()) do
		if d:IsA("BasePart") and d ~= seat then
			local w = Instance.new("WeldConstraint")
			w.Part0 = seat w.Part1 = d w.Parent = seat
			d.Anchored = false
		end
	end
	seat.Anchored = false
end

for _, padModel in ipairs(workspace.KartPads:GetChildren()) do
	local pad = padModel:FindFirstChild("Pad")
	if pad then
		local busy = false
		pad.Touched:Connect(function(hit)
			local char = hit:FindFirstAncestorOfClass("Model")
			local player = char and Players:GetPlayerFromCharacter(char)
			if not player or busy then return end
			if byPlayer[player] and byPlayer[player].Parent then return end
			busy = true
			task.delay(0.8, function() busy = false end)
			local kart = kartTemplate:Clone()
			kart.Parent = workspace
			weldKart(kart)
			kart:PivotTo(pad.CFrame + Vector3.new(0, 3, 0))
			byPlayer[player] = kart
			local root = char:FindFirstChild("HumanoidRootPart")
			local seat = kart:FindFirstChild("Seat")
			if root then root.CFrame = seat.CFrame + Vector3.new(0, 2, 0) end
		end)
	end
end
Players.PlayerRemoving:Connect(function(p) if byPlayer[p] then byPlayer[p]:Destroy() byPlayer[p] = nil end end)
print("[KartService] online")
`,
    }],
    notes: ["Free-drive vehicles: 3 spawn pads with runtime-welded karts."],
  };
}

export function dayNightAddon(): AddonPack {
  return {
    workspace: [], serverStorage: [], replicated: [],
    server: [{
      className: "Script", name: "DayNightCycle",
      source: `${GEN_HEADER}
-- DayNightCycle: advances ClockTime on a smooth 10-minute loop.
-- Streetlamp/ambient feel shifts through Lighting properties.
local Lighting = game:GetService("Lighting")
local DAY_MINUTES = 10
local rate = 24 / (DAY_MINUTES * 60) -- hours per second
while true do
	local dt = task.wait(1)
	Lighting.ClockTime = (Lighting.ClockTime + rate * dt) % 24
	local h = Lighting.ClockTime
	local night = h < 6.3 or h > 20.2
	local dusk = (h >= 6.3 and h < 7.5) or (h >= 18.5 and h <= 20.2)
	local target = night and Color3.fromRGB(38, 44, 66) or dusk and Color3.fromRGB(255, 176, 120) or Color3.fromRGB(139, 144, 150)
	Lighting.OutdoorAmbient = Lighting.OutdoorAmbient:Lerp(target, 0.08)
	Lighting.Brightness = night and 1.1 or dusk and 1.6 or 2
end
`,
    }],
    notes: ["Day/night cycle: 10-minute loop with ambient/brightness transitions."],
  };
}

export function lootAddon(p: Palette, rand: () => number): AddonPack {
  const crates: NodeSpec[] = [];
  for (let i = 0; i < 10; i++) {
    const a = rand() * Math.PI * 2;
    const d = 30 + rand() * 90;
    const c = part({
      name: "Pickup",
      pos: [Math.cos(a) * d, 1.6, Math.sin(a) * d],
      size: [2.6, 2.6, 2.6],
      color: "FFC24F", material: "Neon", castShadow: false, canCollide: false,
      attr: { Currency: "Coins", Value: 25, Respawn: 30 },
    });
    c.props = { ...c.props };
    crates.push(c);
  }
  return {
    workspace: [{ className: "Folder", name: "Loot", children: crates }],
    serverStorage: [], replicated: [],
    server: [{
      className: "Script", name: "LootRuntime",
      source: `${GEN_HEADER}
-- LootRuntime: collectible crates anywhere in workspace named "Pickup".
local Players = game:GetService("Players")
local taken = {}
for _, d in ipairs(workspace:WaitForChild("Loot"):GetDescendants()) do
	if d:IsA("BasePart") and d.Name == "Pickup" then
		d.Touched:Connect(function(hit)
			if taken[d] then return end
			local char = hit:FindFirstAncestorOfClass("Model")
			local pl = char and Players:GetPlayerFromCharacter(char)
			if not pl then return end
			local stats = pl:FindFirstChild("leaderstats")
			local stat = stats and stats:FindFirstChild(d:GetAttribute("Currency") or "Coins")
			if not stat or not stat:IsA("IntValue") then return end
			taken[d] = true
			stat.Value += d:GetAttribute("Value") or 25
			d.Transparency = 1 d.CanCollide = false
			task.wait(d:GetAttribute("Respawn") or 30)
			d.Transparency = 0.1 d.CanCollide = false
			taken[d] = nil
		end)
	end
end
print("[LootRuntime] online")
`,
    }],
    notes: ["Loot system: 10 respawning supply crates wired to leaderstats currency."],
  };
}

export function missionsAddon(p: Palette): AddonPack {
  const markers: NodeSpec[] = [];
  const spots: [number, number][] = [[90, -70], [-80, -110], [10, 150]];
  spots.forEach(([x, z], i) => {
    markers.push(model("Recon" + (i + 1), [
      part({
        name: "Marker", pos: [x, 2, z], size: [2.5, 4, 2.5], color: "22D3EE", material: "Neon", transparency: 0.4, canCollide: false, castShadow: false,
        children: [{ className: "ProximityPrompt", name: "Scout", props: { actionText: "Scout", objectText: "Recon point " + (i + 1), holdDuration: 1, maxDistance: 10 } }],
      }),
      part({ name: "Ring", pos: [x, 0.3, z], size: [7, 0.3, 7], color: "22D3EE", material: "Neon", shape: "Cylinder", castShadow: false }),
    ]));
  });
  return {
    workspace: [{ className: "Folder", name: "Missions", children: markers }],
    serverStorage: [], replicated: [],
    server: [{
      className: "Script", name: "MissionsService",
      source: `${GEN_HEADER}
-- MissionsService: recon-point objective chain; rewards hit the first currency stat.
local Players = game:GetService("Players")
local markers = workspace:WaitForChild("Missions")
local progress = {}

markers.DescendantAdded:Connect(function() end) -- safe if markers stream

local function statFor(player)
	local ls = player:FindFirstChild("leaderstats")
	if not ls then return nil end
	for _, s in ipairs(ls:GetChildren()) do
		if s:IsA("IntValue") and (s.Name == "Coins" or s.Name == "Cash") then return s end
	end
	return ls:FindFirstChildOfClass("IntValue")
end

for _, m in ipairs(markers:GetChildren()) do
	local prompt = m:FindFirstChildOfClass("ProximityPrompt")
	if prompt then
		prompt.Triggered:Connect(function(player)
			progress[player] = progress[player] or {}
			if progress[player][m.Name] then return end
			progress[player][m.Name] = true
			local stat = statFor(player)
			if stat then stat.Value += 50 end
			local doneCount = 0
			for _ in pairs(progress[player]) do doneCount += 1 end
			local remotes = game:GetService("ReplicatedStorage"):FindFirstChild("Remotes")
			local notify = remotes and remotes:FindFirstChild("Notify")
			if notify and notify:IsA("RemoteEvent") then
				notify:FireClient(player, { title = "Recon " .. doneCount .. "/3", body = doneCount >= 3 and "All points scouted. +150 bonus!" or "Point secured. +50", tone = "good" })
				if doneCount >= 3 and stat then stat.Value += 100 end
			end
		end)
	end
end
Players.PlayerRemoving:Connect(function(p) progress[p] = nil end)
print("[MissionsService] online — 3 recon objectives")
`,
    }],
    notes: ["Missions: 3 recon-objective markers with rewards and progression toasts."],
  };
}

export function cityAddon(p: Palette, seed: string): AddonPack {
  const rand = makeRng(seed + ":city");
  return {
    workspace: [cityDistrict(p, 0, -220, rand, { blocks: 6 })],
    server: [], serverStorage: [], replicated: [],
    notes: ["City district: skyscrapers with curtain-wall facades, apartment blocks with balconies, sidewalks, parked vehicles."],
  };
}

export function teamsAddon(): AddonPack {
  return {
    workspace: [], server: [], serverStorage: [],
    replicated: [
      { className: "Folder", name: "TeamConfig", children: [
        { className: "StringValue", name: "Mode", props: { value: "FFA" } },
      ]},
    ],
    notes: ["Multiplayer mode scaffolding (team config)."],
  };
}
