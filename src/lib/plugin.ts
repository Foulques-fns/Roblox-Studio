// Generates the Roblox Studio connector plugin (real Luau), self-configured
// with the deployment origin and the project's connection key.

export function buildPluginSource(key: string, base: string): string {
  return `--[[
	ROBLOX AI STUDIO — Studio Connector Plugin v1.0
	============================================================
	Install: copy this file into your local Plugins folder
	  (Studio → Plugins → Plugins Folder → paste as AIStudioConnector.lua)
	then restart Roblox Studio. The green "AI STUDIO" toolbar button
	toggles the bridge on/off.

	Requires: Game Settings → Security → "Enable Studio Access to APIs".
	Localhost HTTP is allowed for Studio plugins.
	============================================================
]]

local HttpService = game:GetService("HttpService")
local InsertService = game:GetService("InsertService")
local LogService = game:GetService("LogService")
local RunService = game:GetService("RunService")
local Selection = game:GetService("Selection")

local BASE = "${base}"
local KEY = "${key}"
local PLUGIN_VERSION = "1.0"

if RunService:IsRunning() then
	return -- plugins only act in edit mode
end

-- ---------------------------------------------------------------------------
-- Toolbar
-- ---------------------------------------------------------------------------
local toolbar = plugin:CreateToolbar("AI Studio")
local toggle = toolbar:CreateButton("AI STUDIO", "Connect to ROBLOX AI STUDIO", "")
toggle.ClickableWhenViewportHidden = true

local running = false
local bridgeErr = false
local managed = {} -- buildId -> Instance
local opCounts = { done = 0, error = 0 }

local outputBuffer = {}
local MAX_OUTPUT = 150
LogService.MessageOut:Connect(function(text, messageType)
	if #outputBuffer > MAX_OUTPUT then table.remove(outputBuffer, 1) end
	table.insert(outputBuffer, {
		type = tostring(messageType):gsub("Enum.MessageType.", ""),
		text = string.sub(text, 1, 400),
		at = os.date("!%H:%M:%S"),
	})
end)

local function c3(hex)
	hex = hex:gsub("#", "")
	return Color3.fromRGB(tonumber(hex:sub(1, 2), 16), tonumber(hex:sub(3, 4), 16), tonumber(hex:sub(5, 6), 16))
end

local function applyProps(inst, props)
	if not props then return end
	-- attributes first (cheap, class-agnostic)
	if props.attr then
		for k, v in pairs(props.attr) do inst:SetAttribute(k, v) end
	end
	local okSet = function(p, v) pcall(function() inst[p] = v end) end
	if inst:IsA("BasePart") then
		if props.pos then
			local rot = props.rot or { 0, 0, 0 }
			inst.CFrame = CFrame.new(props.pos[1], props.pos[2], props.pos[3])
				* CFrame.fromEulerAnglesYXZ(math.rad(rot[1] or 0), math.rad(rot[2] or 0), math.rad(rot[3] or 0))
		end
		if props.size then inst.Size = Vector3.new(props.size[1], props.size[2], props.size[3]) end
		if props.color then okSet("Color", c3(props.color)) end
		if props.material then pcall(function() inst.Material = Enum.Material[props.material] end) end
		if props.shape then pcall(function() inst.Shape = Enum.PartType[props.shape] end) end
		if props.anchored ~= nil then inst.Anchored = props.anchored end
		if props.canCollide ~= nil then inst.CanCollide = props.canCollide end
		okSet("Transparency", props.transparency or 0)
		okSet("Reflectance", props.reflectance or 0)
		okSet("CastShadow", props.castShadow ~= false)
		if inst:IsA("SpawnLocation") then
			okSet("Neutral", props.neutral ~= false)
			okSet("Duration", props.duration or 0)
		elseif inst:IsA("VehicleSeat") then
			okSet("MaxSpeed", props.maxSpeed or 60)
			okSet("Torque", props.torque or 22)
			okSet("TurnSpeed", props.turnSpeed or 1.2)
		end
	elseif inst:IsA("ScreenGui") then
		okSet("ResetOnSpawn", props.resetOnSpawn ~= false)
		okSet("DisplayOrder", props.displayOrder or 0)
		okSet("IgnoreGuiInset", props.ignoreInset ~= false)
		okSet("Enabled", props.enabled ~= false)
	elseif inst:IsA("GuiObject") then
		if props.posUDim2 then okSet("Position", UDim2.new(props.posUDim2[1], props.posUDim2[2], props.posUDim2[3], props.posUDim2[4])) end
		if props.sizeUDim2 then okSet("Size", UDim2.new(props.sizeUDim2[1], props.sizeUDim2[2], props.sizeUDim2[3], props.sizeUDim2[4])) end
		if props.anchor then okSet("AnchorPoint", Vector2.new(props.anchor[1], props.anchor[2])) end
		if props.bg then okSet("BackgroundColor3", c3(props.bg)) end
		if props.bgTransparency then okSet("BackgroundTransparency", props.bgTransparency) end
		if props.borderSize ~= nil then okSet("BorderSizePixel", props.borderSize) end
		if props.visible ~= nil then okSet("Visible", props.visible) end
		if props.zIndex then okSet("ZIndex", props.zIndex) end
		if props.groupTransparency then okSet("GroupTransparency", props.groupTransparency) end
		if inst:IsA("TextLabel") or inst:IsA("TextButton") then
			if props.text then okSet("Text", tostring(props.text):gsub("\\\\n", "\\n")) end
			if props.textColor then okSet("TextColor3", c3(props.textColor)) end
			if props.textScaled ~= nil then okSet("TextScaled", props.textScaled) end
			if props.textSize then okSet("TextSize", props.textSize) end
			if props.wrapped ~= nil then okSet("TextWrapped", props.wrapped) end
			if props.font then pcall(function() inst.Font = Enum.Font[props.font] end) end
			if props.textX then okSet("TextXAlignment", Enum.TextXAlignment[props.textX]) end
			if props.textY then okSet("TextYAlignment", Enum.TextYAlignment[props.textY]) end
			if inst:IsA("TextButton") and props.autoButtonColor ~= nil then okSet("AutoButtonColor", props.autoButtonColor) end
		elseif inst:IsA("ScrollingFrame") then
			if props.canvasSize then okSet("CanvasSize", UDim2.new(props.canvasSize[1], props.canvasSize[2], props.canvasSize[3], props.canvasSize[4])) end
			if props.scrollBarThickness then okSet("ScrollBarThickness", props.scrollBarThickness) end
			if props.automaticCanvasSize then okSet("AutomaticCanvasSize", Enum.AutomaticSize[props.automaticCanvasSize]) end
			if props.scrollingDirection then okSet("ScrollingDirection", Enum.ScrollingDirection[props.scrollingDirection]) end
		end
	elseif inst:IsA("UICorner") then
		okSet("CornerRadius", UDim.new(0, props.radius or 8))
	elseif inst:IsA("UIStroke") then
		if props.color then okSet("Color", c3(props.color)) end
		okSet("Thickness", props.thickness or 1)
		okSet("Transparency", props.transparency or 0)
		okSet("ApplyStrokeMode", Enum.ApplyStrokeMode[props.applyMode or "Contextual"])
	elseif inst:IsA("UIGradient") then
		if props.color then
			local pts = {}
			for _, pt in ipairs(props.color) do
				table.insert(pts, ColorSequenceKeypoint.new(pt[1], c3(pt[2])))
			end
			if #pts >= 1 then
				if #pts == 1 then table.insert(pts, pts[1]) end
				okSet("Color", ColorSequence.new(pts))
			end
		end
		okSet("Rotation", props.rotation or 0)
	elseif inst:IsA("UIListLayout") then
		okSet("FillDirection", Enum.FillDirection[props.fillDirection or "Vertical"])
		okSet("Padding", UDim.new(0, props.padding or 0))
		okSet("SortOrder", Enum.SortOrder.LayoutOrder)
		if props.hAlign then okSet("HorizontalAlignment", Enum.HorizontalAlignment[props.hAlign]) end
		if props.vAlign then okSet("VerticalAlignment", Enum.VerticalAlignment[props.vAlign]) end
	elseif inst:IsA("UIPadding") then
		okSet("PaddingLeft", UDim.new(0, props.left or 0))
		okSet("PaddingRight", UDim.new(0, props.right or 0))
		okSet("PaddingTop", UDim.new(0, props.top or 0))
		okSet("PaddingBottom", UDim.new(0, props.bottom or 0))
	elseif inst:IsA("UIAspectRatioConstraint") then
		okSet("AspectRatio", props.ratio or 1)
	elseif inst:IsA("SpecialMesh") then
		pcall(function() inst.MeshType = Enum.MeshType[props.meshType or "Brick"] end)
		if props.scale then okSet("Scale", Vector3.new(props.scale[1], props.scale[2], props.scale[3])) end
		if props.offset then okSet("Offset", Vector3.new(props.offset[1], props.offset[2], props.offset[3])) end
		if props.textureId and props.textureId ~= "" then okSet("TextureId", props.textureId) end
	elseif inst:IsA("Sound") then
		if props.soundId then okSet("SoundId", props.soundId) end
		okSet("Volume", props.volume or 0.5)
		okSet("Looped", props.looped == true)
		okSet("Playing", props.playing == true)
	elseif inst:IsA("Light") then
		okSet("Brightness", props.brightness or 2)
		if props.color then okSet("Color", c3(props.color)) end
		okSet("Range", props.range or 16)
		okSet("Shadows", props.shadows == true)
		if inst:IsA("SpotLight") then okSet("Angle", props.angle or 60) okSet("Face", Enum.NormalId.Front) end
	elseif inst:IsA("ParticleEmitter") then
		okSet("Rate", props.rate or 10)
		okSet("Enabled", props.enabled ~= false)
		if props.lifetime then okSet("Lifetime", NumberRange.new(props.lifetime[1], props.lifetime[2])) end
		if props.speed then okSet("Speed", NumberRange.new(props.speed[1], props.speed[2])) end
		if props.size then
			local pts = {}
			for _, pt in ipairs(props.size) do table.insert(pts, NumberSequenceKeypoint.new(pt[1], pt[2])) end
			if #pts >= 2 then okSet("Size", NumberSequence.new(pts)) end
		end
		if props.transparency then
			local pts = {}
			for _, pt in ipairs(props.transparency) do table.insert(pts, NumberSequenceKeypoint.new(pt[1], pt[2])) end
			if #pts >= 2 then okSet("Transparency", NumberSequence.new(pts)) end
		end
		if props.color then
			local pts = {}
			for _, pt in ipairs(props.color) do table.insert(pts, ColorSequenceKeypoint.new(pt[1], c3(pt[2]))) end
			if #pts >= 1 then
				if #pts == 1 then table.insert(pts, pts[1]) end
				okSet("Color", ColorSequence.new(pts))
			end
		end
		if props.texture and props.texture ~= "" then okSet("Texture", props.texture) end
		okSet("LightEmission", props.lightEmission or 0)
	elseif inst:IsA("BillboardGui") then
		if props.sizeUDim2 then okSet("Size", UDim2.new(props.sizeUDim2[1], props.sizeUDim2[2], props.sizeUDim2[2] and props.sizeUDim2[3], props.sizeUDim2[4])) end
		if props.studsOffset then okSet("StudsOffset", Vector3.new(props.studsOffset[1], props.studsOffset[2], props.studsOffset[3])) end
		okSet("MaxDistance", props.maxDistance or 120)
	elseif inst:IsA("Humanoid") then
		okSet("Health", props.health or 100)
		okSet("MaxHealth", props.maxHealth or 100)
		okSet("WalkSpeed", props.walkSpeed or 16)
	elseif inst:IsA("ProximityPrompt") then
		okSet("ActionText", props.actionText or "Interact")
		okSet("ObjectText", props.objectText or "")
		okSet("MaxActivationDistance", props.maxDistance or 10)
	elseif inst:IsA("IntValue") then
		okSet("Value", props.value or 0)
	elseif inst:IsA("Atmosphere") then
		if props.color then okSet("Color", c3(props.color)) end
		if props.decay then okSet("Decay", c3(props.decay)) end
		okSet("Density", props.density or 0.3)
	end
end

local SERVICES = { "Workspace", "ReplicatedStorage", "ServerScriptService", "ServerStorage", "StarterGui", "StarterPlayer", "SoundService", "Lighting", "Teams" }

local function serviceFor(name)
	if name == "StarterPlayer" then
		-- client scripts belong in StarterPlayerScripts, not the service root
		local sp = game:GetService("StarterPlayer")
		return sp:FindFirstChildOfClass("StarterPlayerScripts") or sp
	end
	for _, s in ipairs(SERVICES) do
		if s == name then return game:GetService(s) end
	end
	return nil
end

local function buildInstance(def)
	local parent
	if def.parentId and managed[def.parentId] then
		parent = managed[def.parentId]
	elseif def.service then
		parent = serviceFor(def.service)
	end
	if not parent then return nil, "no parent" end

	-- script source assign needs create/disabled semantics
	local ok, inst = pcall(function()
		local i = Instance.new(def.className)
		i.Name = def.name
		i:SetAttribute("AIS_SYNC", true)
		if def.source and (def.className == "Script" or def.className == "LocalScript" or def.className == "ModuleScript") then
			i.Source = def.source
		end
		applyProps(i, def.props)
		i.Parent = parent
		return i
	end)
	if not ok then
		return nil, tostring(inst)
	end
	managed[def.id] = inst
	return inst
end

local function clearManaged()
	local removed = 0
	for _, svcName in ipairs(SERVICES) do
		local svc = serviceFor(svcName)
		if svc then
			for _, d in ipairs(svc:GetDescendants()) do
				if d:GetAttribute("AIS_SYNC") then
					pcall(function() d:Destroy() end)
					removed += 1
				end
			end
		end
	end
	managed = {}
	return removed
end

local function drainOutput()
	if #outputBuffer == 0 then return nil end
	local copy = outputBuffer
	outputBuffer = {}
	return copy
end

local function report(opId, status, result, statusText)
	local body = {
		key = KEY,
		opId = opId,
		status = status,
		result = result or {},
		statusText = statusText or (running and "connected" or "disconnected"),
	}
	local out = drainOutput()
	if out then body.output = out end
	pcall(function()
		HttpService:RequestAsync({
			Url = BASE .. "/api/bridge/report",
			Method = "POST",
			Headers = { ["Content-Type"] = "application/json" },
			Body = HttpService:JSONEncode(body),
		})
	end)
end

local function executeOp(op)
	local p = op.payload
	if p.op == "clear_managed" then
		local n = clearManaged()
		return { removed = n }
	elseif p.op == "build_batch" or p.op == "build_tree" then
		local made = 0
		local errs = {}
		for _, def in ipairs(p.batch) do
			local inst, err = buildInstance(def)
			if inst then made += 1 else table.insert(errs, (def.name or "?") .. ": " .. tostring(err)) end
		end
		return { built = made, errors = errs }
	elseif p.op == "build_complete" then
		Selection:Set({})
		print(("[AI STUDIO] Build stream finished — %d nodes delivered."):format(p.nodes or 0))
		return { complete = true }
	elseif p.op == "insert_asset" then
		local ok, modelOrErr = pcall(function()
			return InsertService:LoadAsset(p.assetId)
		end)
		if ok and modelOrErr then
			modelOrErr.Parent = game:GetService(p.service or "Workspace")
			if p.name then pcall(function() modelOrErr.Name = p.name end) end
			return { inserted = p.assetId }
		end
		return nil, "LoadAsset failed for " .. tostring(p.assetId) .. " (asset may be off-sale or restricted)"
	elseif p.op == "delete_by_path" then
		local segs = string.split(p.path or "", "/")
		local svc = serviceFor(segs[1] or "")
		local node = svc
		for i = 2, #segs do
			node = node and node:FindFirstChild(segs[i])
		end
		if node and node:GetAttribute("AIS_SYNC") then
			node:Destroy()
			return { deleted = p.path }
		end
		return nil, "refused: path not managed by AI Studio (" .. tostring(p.path) .. ")"
	elseif p.op == "request_playtest" then
		warn("[AI STUDIO] Play-test checklist: press Play (F5). Watch Output for [AIS] lines: stage services, UI controller and DataService each print status. I will stream your Output back to the platform.")
		return { checklist = true }
	end
	return nil, "unknown op: " .. tostring(p.op)
end

local function poll()
	local ok, res = pcall(function()
		return HttpService:RequestAsync({
			Url = BASE .. "/api/bridge/poll?key=" .. KEY .. "&place=" .. HttpService:UrlEncode(game.Name) .. "&version=" .. PLUGIN_VERSION,
			Method = "GET",
		})
	end)
	if not ok or not res.Success then
		if not bridgeErr then
			bridgeErr = true
			warn("[AI STUDIO] Bridge unreachable at " .. BASE .. ". Ensure the platform is running, then click the AI STUDIO button again.")
		end
		task.wait(4)
		return
	end
	bridgeErr = false
	local body = HttpService:JSONDecode(res.Body)
	if body and body.ops then
		for _, op in ipairs(body.ops) do
			local result, err = executeOp(op)
			if result then
				opCounts.done += 1
				report(op.id, "done", result)
			else
				opCounts.error += 1
				report(op.id, "error", { error = err or "unknown" })
			end
		end
	end
	task.wait(0.2)
end

toggle.Click:Connect(function()
	running = not running
	toggle:SetActive(running)
	if running then
		print("[AI STUDIO] Connector armed. Polling " .. BASE)
		report(nil, nil, {}, "connected")
		task.spawn(function()
			while running do
				poll()
			end
			report(nil, nil, {}, "disconnected")
		end)
	else
		print("[AI STUDIO] Connector paused — ran " .. opCounts.done .. " ops (" .. opCounts.error .. " errors)")
	end
end)

print("[AI STUDIO] Connector loaded. Click the AI STUDIO toolbar button to connect.")
`;
}
