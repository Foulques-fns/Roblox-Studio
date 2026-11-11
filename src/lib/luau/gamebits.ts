import type { NodeSpec } from "@/lib/types";
import { part, model } from "@/lib/gen/builder";
import { GEN_HEADER } from "@/lib/luau/shared";

// ---------------------------------------------------------------------------
// Runtime rig assembly: welds every BasePart of models marked AIS_Rig to their
// HumanoidRootPart. Real welding performed at runtime — standard studio technique.
// ---------------------------------------------------------------------------
export const RIG_ASSEMBLER = `${GEN_HEADER}
-- RigAssembler: welds all parts of models marked with attribute AIS_Rig = true
-- to their HumanoidRootPart so NPCs and vehicles behave as single assemblies.
local Workspace = game:GetService("Workspace")

local function weldModel(m: Model)
	local root = m:FindFirstChild("HumanoidRootPart") or m.PrimaryPart
	if not root then return end
	for _, d in ipairs(m:GetDescendants()) do
		if d:IsA("BasePart") and d ~= root then
			local w = Instance.new("WeldConstraint")
			w.Part0 = root
			w.Part1 = d
			w.Parent = root
			d.Anchored = false
			d.CanCollide = false
		end
	end
	root.Anchored = false
end

for _, m in ipairs(Workspace:GetDescendants()) do
	if m:IsA("Model") and m:GetAttribute("AIS_Rig") then
		weldModel(m)
	end
end

return true
`;

/** Simple but real blocky NPC rig (R6-style minimal) with Humanoid. */
export function mobRig(name: string, opts: { color: string; h: number; health: number; speed: number; pos: [number, number, number]; damage: number; rewardCoins?: number; rewardXp?: number }): NodeSpec {
  const s = opts.h / 5; // scale factor relative to ~5 stud humanoid
  const [x, y, z] = opts.pos;
  const p = (n: string, dy: number, size: [number, number, number], dx = 0, extra: Record<string, unknown> = {}) =>
    part({
      name: n,
      pos: [x + dx * s, y + dy * s, z],
      size: [size[0] * s, size[1] * s, size[2] * s],
      color: opts.color,
      material: "SmoothPlastic",
      anchored: false,
      ...extraProps(extra),
    });
  return {
    className: "Model",
    name,
    props: { attr: { AIS_Rig: true, MobDamage: opts.damage, MobHealth: opts.health, MobSpeed: opts.speed, RewardCoins: opts.rewardCoins ?? 0, RewardXp: opts.rewardXp ?? 0 } },
    children: [
      p("HumanoidRootPart", 2.5, [2, 1.6, 1], 0, { transparency: 1, canCollide: false }),
      p("Torso", 2.5, [2, 1.6, 1]),
      p("Head", 3.7, [1.2, 1.2, 1.2], 0, { shape: "Ball" }),
      p("Left Arm", 2.5, [0.7, 1.6, 0.7], -1.35),
      p("Right Arm", 2.5, [0.7, 1.6, 0.7], 1.35),
      p("Left Leg", 0.9, [0.8, 1.8, 0.8], -0.5),
      p("Right Leg", 0.9, [0.8, 1.8, 0.8], 0.5),
      {
        className: "Humanoid",
        name: "Humanoid",
        props: { health: opts.health, maxHealth: opts.health, walkSpeed: opts.speed },
      },
    ],
  };
}

function extraProps(e: Record<string, unknown>): Record<string, unknown> {
  return e;
}

/** Mob placement fixup: limbs offsets relative to torso. Handled via pos math above. */

// ---------------------------------------------------------------------------
// Mob AI module (server). Chases nearest living player, touch damage, rewards.
// ---------------------------------------------------------------------------
export const MOB_AI_MODULE = `${GEN_HEADER}
-- MobAI: chase/attack loop for rigs produced by MobFactory.
-- Tuned via attributes on the mob Model: MobDamage, MobSpeed, RewardCoins, RewardXp.
local Players = game:GetService("Players")
local PathfindingService = game:GetService("PathfindingService")

local MobAI = {}
local active: {[Model]: boolean} = {}

local function nearestPlayerRoot(pos: Vector3, range: number): BasePart?
	local best: BasePart? = nil
	local bestDist = range
	for _, pl in ipairs(Players:GetPlayers()) do
		local char = pl.Character
		local root = char and char:FindFirstChild("HumanoidRootPart")
		local hum = char and char:FindFirstChildOfClass("Humanoid")
		if root and hum and hum.Health > 0 then
			local d = (root.Position - pos).Magnitude
			if d < bestDist then best, bestDist = root, d end
		end
	end
	return best
end

function MobAI.run(mob: Model, onKilled: (Player) -> ())
	if active[mob] then return end
	active[mob] = true
	local hum = mob:FindFirstChildOfClass("Humanoid")
	local root = mob:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not hum or not root then return end
	hum.WalkSpeed = mob:GetAttribute("MobSpeed") or 12
	local damage = mob:GetAttribute("MobDamage") or 10
	local cooldowns: {[Instance]: number} = {}

	for _, d in ipairs(mob:GetDescendants()) do
		if d:IsA("BasePart") then
			d.Touched:Connect(function(hit)
				local char = hit:FindFirstAncestorOfClass("Model")
				if not char then return end
				local hum2 = char:FindFirstChildOfClass("Humanoid")
				local pl = Players:GetPlayerFromCharacter(char)
				if not hum2 or not pl or hum2.Health <= 0 then return end
				local now = os.clock()
				if cooldowns[char] and now - cooldowns[char] < 0.8 then return end
				cooldowns[char] = now
				hum2:TakeDamage(damage)
			end)
		end
	end

	task.spawn(function()
		while mob.Parent and hum.Health > 0 do
			local target = nearestPlayerRoot(root.Position, 140)
			if target then
				hum:MoveTo(target.Position)
			end
			task.wait(0.35)
		end
	end)

	hum.Died:Connect(function()
		local killer = hum:GetAttribute("LastHitBy")
		if killer then
			local pl = Players:FindFirstChild(killer)
			if pl then pcall(onKilled, pl) end
		end
		task.wait(1.5)
		if mob.Parent then mob:Destroy() end
	end)
end

-- Marker used by combat scripts to attribute kills.
function MobAI.tagHit(humanoid: Humanoid, playerName: string)
	humanoid:SetAttribute("LastHitBy", playerName)
end

return MobAI
`;

// ---------------------------------------------------------------------------
// Sword tool: real Tool with server-authoritative damage script.
// ---------------------------------------------------------------------------
export function swordTool(name: string, color: string, damage: number): NodeSpec {
  return {
    className: "Tool",
    name,
    props: { attr: { Damage: damage } },
    children: [
      part({ name: "Handle", pos: [0, 0, 0], size: [1, 4, 0.6], color, material: "Metal", anchored: false }),
      {
        className: "Script",
        name: "SwordServer",
        source: `${GEN_HEADER}
-- SwordServer: server-authoritative melee damage with swing cooldown.
local tool = script.Parent
local handle = tool:WaitForChild("Handle")
local DAMAGE = tool:GetAttribute("Damage") or ${damage}
local MobAI = nil
do
	local sss = game:GetService("ServerScriptService")
	local mods = sss:FindFirstChild("Modules")
	if mods and mods:FindFirstChild("MobAI") then
		MobAI = require(mods.MobAI)
	end
end

local swinging = false
tool.Activated:Connect(function()
	if swinging then return end
	swinging = true
	task.delay(0.5, function() swinging = false end)
end)

local hitCooldown: {[Instance]: number} = {}
handle.Touched:Connect(function(hit)
	if not swinging then return end
	local char = tool.Parent
	local player = game:GetService("Players"):GetPlayerFromCharacter(char)
	if not player then return end
	local targetChar = hit:FindFirstAncestorOfClass("Model")
	if not targetChar or targetChar == char then return end
	local hum = targetChar:FindFirstChildOfClass("Humanoid")
	if not hum or hum.Health <= 0 then return end
	local now = os.clock()
	if hitCooldown[targetChar] and now - hitCooldown[targetChar] < 0.5 then return end
	hitCooldown[targetChar] = now
	if MobAI then MobAI.tagHit(hum, player.Name) end
	hum:TakeDamage(DAMAGE)
end)
`,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Obby runtime: KillBricks, moving platforms (Mover), fading platforms (Fader).
// Driven by name conventions inside Workspace.Course.
// ---------------------------------------------------------------------------
export const OBBY_RUNTIME = `${GEN_HEADER}
-- ObbyRuntime: powers Course hazards via naming/attribute conventions:
--   "KillBrick"            -> kills characters on touch
--   "Mover" (attr MoveAxis=Vector3 string "x,y,z", MoveDist, MoveSpeed)
--   "Fader" (attr FadeTime) -> fades out and restores
local TweenService = game:GetService("TweenService")

local course = workspace:WaitForChild("Course", 30)
if not course then warn("[ObbyRuntime] Workspace.Course missing") return end

local killCooldown: {[Instance]: number} = {}

local function hookKillBrick(p: BasePart)
	p.Touched:Connect(function(hit)
		local char = hit:FindFirstAncestorOfClass("Model")
		if not char then return end
		local hum = char:FindFirstChildOfClass("Humanoid")
		if not hum or hum.Health <= 0 then return end
		local now = os.clock()
		if killCooldown[char] and now - killCooldown[char] < 0.5 then return end
		killCooldown[char] = now
		hum.Health = 0
	end)
end

local function hookMover(p: BasePart)
	local axis = p:GetAttribute("MoveAxis") or "0,1,0"
	local dist = p:GetAttribute("MoveDist") or 12
	local speed = p:GetAttribute("MoveSpeed") or 3
	local parts = string.split(axis, ",")
	local dir = Vector3.new(tonumber(parts[1]) or 0, tonumber(parts[2]) or 0, tonumber(parts[3]) or 0)
	local origin = p.CFrame
	local target = origin + dir.Unit * dist
	local info = TweenInfo.new(speed, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true)
	TweenService:Create(p, info, {CFrame = target}):Play()
end

local function hookFader(p: BasePart)
	local fadeTime = p:GetAttribute("FadeTime") or 1.2
	local busy: {[Instance]: boolean} = {}
	p.Touched:Connect(function(hit)
		local char = hit:FindFirstAncestorOfClass("Model")
		if not char or busy[char] then return end
		if not char:FindFirstChildOfClass("Humanoid") then return end
		busy[char] = true
		task.delay(0.45, function()
			TweenService:Create(p, TweenInfo.new(fadeTime), {Transparency = 1}):Play()
			p.CanCollide = false
			task.wait(2.4)
			p.CanCollide = true
			TweenService:Create(p, TweenInfo.new(0.4), {Transparency = p:GetAttribute("BaseT") or 0}):Play()
			task.wait(0.5)
			busy[char] = nil
		end)
	end)
	p:SetAttribute("BaseT", p.Transparency)
end

for _, d in ipairs(course:GetDescendants()) do
	if d:IsA("BasePart") then
		if d.Name == "KillBrick" then hookKillBrick(d)
		elseif d.Name == "Mover" then hookMover(d)
		elseif d.Name == "Fader" then hookFader(d) end
	end
end

print("[ObbyRuntime] hazards armed")
`;

/** Pickup runtime: parts named "Pickup" with attrs Value/Currency/Respawn. */
export const PICKUP_RUNTIME = `${GEN_HEADER}
-- PickupRuntime: collectible parts anywhere in workspace named "Pickup".
-- Attributes: Currency (leaderstat name), Value (number), Respawn (seconds).
local Players = game:GetService("Players")
local debounce: {[BasePart]: boolean} = {}

local function hook(p: BasePart)
	p.Touched:Connect(function(hit)
		if debounce[p] then return end
		local char = hit:FindFirstAncestorOfClass("Model")
		local pl = char and Players:GetPlayerFromCharacter(char)
		if not pl then return end
		local stats = pl:FindFirstChild("leaderstats")
		if not stats then return end
		local currency = p:GetAttribute("Currency") or "Coins"
		local stat = stats:FindFirstChild(currency)
		if not stat or not stat:IsA("IntValue") then return end
		debounce[p] = true
		stat.Value += p:GetAttribute("Value") or 1
		p.Transparency = 1
		p.CanCollide = false
		task.wait(p:GetAttribute("Respawn") or 20)
		p.Transparency = 0.06
		p.CanCollide = true
		debounce[p] = false
	end)
end

for _, d in ipairs(workspace:GetDescendants()) do
	if d:IsA("BasePart") and d.Name == "Pickup" then hook(d) end
end
`;
