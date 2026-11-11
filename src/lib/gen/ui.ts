import {
  frame, label, button, corner, stroke, gradient, padding, scrollFrame, gui,
  type Palette, hex,
} from "@/lib/gen/builder";
import type { NodeSpec } from "@/lib/types";
import type { MonetizationSpec } from "@/lib/gen/monet";
import { GEN_HEADER } from "@/lib/luau/shared";

// ---------------------------------------------------------------------------
// Shared UI component builders (produce real ScreenGui instance trees)
// ---------------------------------------------------------------------------

export interface ChipSpec { key: string; label: string; color: string; icon?: string }

export function hudChips(p: Palette, chips: ChipSpec[]): NodeSpec {
  const w = 170 * chips.length + 10;
  return frame("Stats", {
    posUDim2: [0.5, -w / 2, 0, 12],
    sizeUDim2: [0, w, 0, 44],
    bgTransparency: 1,
  }, chips.map((c, i) =>
    frame("Chip_" + c.key, {
      posUDim2: [0, i * 170, 0, 0],
      sizeUDim2: [0, 160, 0, 44],
      bg: hex(p.uiPanel),
      bgTransparency: 0.15,
      borderSize: 0,
    }, [
      corner(10),
      stroke(hex(c.color), 1.5, 0.25),
      frame("Dot", {
        posUDim2: [0, 12, 0.5, -9],
        sizeUDim2: [0, 18, 0, 18],
        bg: hex(c.color),
        borderSize: 0,
      }, [corner(9)]),
      label("Value", {
        posUDim2: [0, 38, 0, 0],
        sizeUDim2: [1, -44, 1, 0],
        text: "0",
        textColor: hex(p.uiText),
        textScaled: true,
        font: "SourceSansBold",
      }),
      label("Lbl", {
        posUDim2: [0, 38, 1, -13],
        sizeUDim2: [1, -44, 0, 12],
        text: c.label.toUpperCase(),
        textColor: "8B93A7",
        textScaled: true,
        font: "SourceSans",
      }),
    ]),
  ));
}

export function sideRail(p: Palette, items: { action: string; text: string; color: string }[]): NodeSpec {
  return frame("Menu", {
    posUDim2: [0, 12, 0.5, -(items.length * 54) / 2],
    sizeUDim2: [0, 64, 0, items.length * 58],
    bgTransparency: 1,
  }, items.map((b, i) =>
    button(b.action, {
      posUDim2: [0, 0, 0, i * 58],
      sizeUDim2: [0, 64, 0, 52],
      bg: hex(p.uiPanel),
      bgTransparency: 0.1,
      borderSize: 0,
      text: "",
    }, [
      corner(12),
      stroke(hex(b.color), 1.5, 0.35),
      label("T", {
        sizeUDim2: [1, 0, 1, 0],
        text: b.text,
        textColor: hex(p.uiText),
        textScaled: true,
        font: "SourceSansBold",
        bgTransparency: 1,
      }, [padding(6, 4, 6, 4)]),
    ]),
  ));
}

export function panelFrame(p: Palette, name: string, title: string, size: [number, number], children: NodeSpec[]): NodeSpec {
  return frame(name, {
    anchor: [0.5, 0.5],
    posUDim2: [0.5, 0, 0.5, 0],
    sizeUDim2: [0, size[0], 0, size[1]],
    bg: hex(p.uiBg),
    bgTransparency: 0.03,
    borderSize: 0,
    visible: false,
  }, [
    corner(16),
    stroke(hex(p.uiAccent), 1.5, 0.5),
    frame("Header", {
      sizeUDim2: [1, 0, 0, 54],
      bg: hex(p.uiPanel),
      bgTransparency: 0.25,
      borderSize: 0,
    }, [
      corner(16),
      label("Title", {
        posUDim2: [0, 20, 0, 0],
        sizeUDim2: [1, -80, 1, 0],
        text: title,
        textColor: hex(p.uiText),
        textScaled: true,
        font: "SourceSansBold",
        textX: "Left",
      }),
      button("Close", {
        anchor: [1, 0.5],
        posUDim2: [1, -12, 0.5, 0],
        sizeUDim2: [0, 34, 0, 34],
        bg: "2A3040",
        text: "X",
        textColor: hex(p.uiText),
        textScaled: true,
        borderSize: 0,
      }, [corner(8)]),
    ]),
    frame("Body", {
      posUDim2: [0, 0, 0, 54],
      sizeUDim2: [1, 0, 1, -54],
      bgTransparency: 1,
    }, children),
  ]);
}

export function shopPanel(p: Palette, spec: MonetizationSpec): NodeSpec {
  const cards: NodeSpec[] = [];
  const all: { kind: "product" | "pass"; s: { key: string; name: string; description: string; price: number } }[] = [
    ...spec.products.map((s) => ({ kind: "product" as const, s })),
    ...spec.passes.map((s) => ({ kind: "pass" as const, s })),
  ];
  const cols = 2;
  const cardW = 250;
  const cardH = 128;
  all.forEach(({ kind, s }, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const accent = kind === "pass" ? "FFD54A" : p.uiAccent;
    cards.push(frame("Card_" + s.key, {
      posUDim2: [0, col * (cardW + 14), 0, row * (cardH + 14)],
      sizeUDim2: [0, cardW, 0, cardH],
      bg: hex(p.uiPanel),
      bgTransparency: 0.08,
      borderSize: 0,
    }, [
      corner(12),
      stroke(hex(accent), 1.5, 0.4),
      frame("Icon", {
        posUDim2: [0, 12, 0, 12],
        sizeUDim2: [0, 44, 0, 44],
        bg: hex(accent),
        bgTransparency: kind === "pass" ? 0 : 0.6,
        borderSize: 0,
      }, [corner(10), gradient(hex(accent), hex(p.primary), 45)]),
      label("Name", {
        posUDim2: [0, 68, 0, 10],
        sizeUDim2: [1, -76, 0, 24],
        text: s.name,
        textColor: hex(p.uiText),
        textScaled: true,
        font: "SourceSansBold",
        textX: "Left",
      }),
      label("Desc", {
        posUDim2: [0, 68, 0, 36],
        sizeUDim2: [1, -76, 0, 44],
        text: s.description,
        textColor: "9AA3B8",
        textSize: 13,
        font: "SourceSans",
        textX: "Left",
        textY: "Top",
        wrapped: true,
      }),
      label("Tag", {
        posUDim2: [0, 12, 0, 62],
        sizeUDim2: [0, 44, 0, 18],
        text: kind === "pass" ? "PASS" : "ITEM",
        textColor: hex(p.uiBg),
        textSize: 11,
        font: "SourceSansBold",
        bg: hex(accent),
        borderSize: 0,
      }, [corner(6)]),
      button(kind === "pass" ? "BuyPass_" + s.key : "BuyProduct_" + s.key, {
        posUDim2: [0, 12, 1, -44],
        sizeUDim2: [1, -24, 0, 34],
        bg: hex(accent),
        text: "R$ " + s.price,
        textColor: "10121A",
        textScaled: true,
        borderSize: 0,
      }, [corner(9)]),
    ]));
  });
  const rows = Math.ceil(all.length / cols);
  return panelFrame(p, "Shop", "SHOP", [560, Math.min(120 + rows * (cardH + 14), 460)], [
    scrollFrame("Cards", {
      posUDim2: [0, 12, 0, 12],
      sizeUDim2: [1, -24, 1, -24],
    }, cards),
  ]);
}

export function settingsPanel(p: Palette): NodeSpec {
  const row = (name: string, labelText: string, y: number): NodeSpec =>
    frame(name + "Row", {
      posUDim2: [0, 0, 0, y],
      sizeUDim2: [1, 0, 0, 56],
      bg: hex(p.uiPanel),
      bgTransparency: 0.2,
      borderSize: 0,
    }, [
      corner(10),
      label("Lbl", {
        posUDim2: [0, 16, 0, 0],
        sizeUDim2: [1, -130, 1, 0],
        text: labelText,
        textColor: hex(p.uiText),
        textScaled: true,
        textX: "Left",
      }),
      button(name, {
        anchor: [1, 0.5],
        posUDim2: [1, -14, 0.5, 0],
        sizeUDim2: [0, 96, 0, 38],
        bg: hex(p.uiAccent),
        text: "ON",
        textColor: "10121A",
        textScaled: true,
        borderSize: 0,
      }, [corner(9)]),
    ]);
  return panelFrame(p, "Settings", "SETTINGS", [430, 300], [
    frame("List", { posUDim2: [0, 16, 0, 12], sizeUDim2: [1, -32, 1, -24], bgTransparency: 1 }, [
      row("Toggle_Music", "Music", 0),
      row("Toggle_Sfx", "Sound effects", 66),
      row("Toggle_Shake", "Camera shake", 132),
    ]),
  ]);
}

export function resultScreen(p: Palette): NodeSpec {
  return frame("Result", {
    anchor: [0.5, 0.5],
    posUDim2: [0.5, 0, 0.42, 0],
    sizeUDim2: [0, 480, 0, 210],
    bg: hex(p.uiBg),
    bgTransparency: 0.05,
    borderSize: 0,
    visible: false,
    zIndex: 50,
  }, [
    corner(18),
    stroke(hex(p.uiAccent), 2, 0.3),
    label("Title", {
      posUDim2: [0, 0, 0, 26],
      sizeUDim2: [1, 0, 0, 54],
      text: "VICTORY",
      textColor: hex(p.uiAccent),
      textScaled: true,
      textX: "Center",
    }),
    label("Subtitle", {
      posUDim2: [0, 24, 0, 92],
      sizeUDim2: [1, -48, 0, 44],
      text: "",
      textColor: "B9C1D4",
      textSize: 18,
      textX: "Center",
      wrapped: true,
    }),
    button("ResultOk", {
      anchor: [0.5, 1],
      posUDim2: [0.5, 0, 1, -24],
      sizeUDim2: [0, 180, 0, 42],
      bg: hex(p.uiAccent),
      text: "CONTINUE",
      textColor: "10121A",
      textScaled: true,
      borderSize: 0,
    }, [corner(10)]),
  ]);
}

export function toastArea(p: Palette): NodeSpec {
  return frame("Toasts", {
    anchor: [1, 1],
    posUDim2: [1, -14, 1, -14],
    sizeUDim2: [0, 320, 0, 320],
    bgTransparency: 1,
  }, [
    {
      className: "CanvasGroup",
      name: "ToastTemplate",
      props: {
        sizeUDim2: [1, 0, 0, 74],
        bg: hex(p.uiPanel),
        bgTransparency: 0.05,
        borderSize: 0,
        visible: false,
        groupTransparency: 1,
      },
      children: [
      corner(12),
      stroke(hex(p.uiAccent), 1.5, 0.5),
      label("Title", {
        posUDim2: [0, 14, 0, 8],
        sizeUDim2: [1, -28, 0, 22],
        text: "",
        textColor: hex(p.uiText),
        textScaled: true,
        textX: "Left",
      }),
      label("Body", {
        posUDim2: [0, 14, 0, 32],
        sizeUDim2: [1, -28, 0, 36],
        text: "",
        textColor: "9AA3B8",
        textSize: 13,
        textX: "Left",
        textY: "Top",
        wrapped: true,
      }),
      ],
    },
  ]);
}

export function loadingGui(p: Palette, title: string): NodeSpec {
  return gui("LoadingScreen", { displayOrder: 50, resetOnSpawn: false }, [
    {
      className: "CanvasGroup",
      name: "Root",
      props: {
        sizeUDim2: [1, 0, 1, 0],
        bg: hex(p.uiBg),
        borderSize: 0,
      },
      children: [
      gradient(hex(p.uiBg), hex(p.uiPanel), 115),
      label("GameTitle", {
        anchor: [0.5, 0.5],
        posUDim2: [0.5, 0, 0.42, 0],
        sizeUDim2: [0.7, 0, 0, 72],
        text: title.toUpperCase(),
        textColor: hex(p.uiText),
        textScaled: true,
        textX: "Center",
      }, [gradient(hex(p.uiAccent), hex(p.primary), 0)]),
      frame("BarBg", {
        anchor: [0.5, 0.5],
        posUDim2: [0.5, 0, 0.55, 0],
        sizeUDim2: [0, 340, 0, 12],
        bg: hex(p.uiPanel),
        borderSize: 0,
      }, [
        corner(6),
        frame("Fill", {
          sizeUDim2: [0, 0, 1, 0],
          bg: hex(p.uiAccent),
          borderSize: 0,
        }, [corner(6)]),
      ]),
      label("Hint", {
        anchor: [0.5, 0.5],
        posUDim2: [0.5, 0, 0.6, 8],
        sizeUDim2: [0.6, 0, 0, 20],
        text: "Preparing your world...",
        textColor: "8B93A7",
        textScaled: true,
        textX: "Center",
      }),
      ],
    },
  ]);
}

// ---------------------------------------------------------------------------
// Client controller framework (LocalScript under StarterPlayerScripts)
// ---------------------------------------------------------------------------

export function uiControllerSource(opts: { guiName: string; hooks: string }): string {
  return `${GEN_HEADER}
-- UIController: wires the entire generated interface to game systems.
-- Every button is functional: opens/closes panels, prompts real purchases,
-- toggles audio, and reacts to server-pushed stat/notification events.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local MarketplaceService = game:GetService("MarketplaceService")
local SoundService = game:GetService("SoundService")

local LocalPlayer = Players.LocalPlayer
local Remotes = require(ReplicatedStorage:WaitForChild("Modules"):WaitForChild("RemoteService"))
local ShopConfig = require(ReplicatedStorage:WaitForChild("ShopConfig"))

local playerGui = LocalPlayer:WaitForChild("PlayerGui")
local root = playerGui:WaitForChild("${opts.guiName}", 30)
assert(root, "[UI] missing ScreenGui ${opts.guiName}")

local GUI = root
local TOASTS = GUI:WaitForChild("Toasts")
local TOAST_TPL = TOASTS:WaitForChild("ToastTemplate")

local state = { music = true, sfx = true, shake = true }
local openStack: {GuiObject} = {}

-- Forward-declared hooks, assigned by the genre-specific section at the bottom.
local onStats: (stats: {[string]: any}) -> () = function() end
local onButton: (name: string) -> () = function() end

-- Responsive scaling for mobile / tablet
local uiScale = Instance.new("UIScale")
uiScale.Parent = GUI
local function applyScale()
	local viewport = workspace.CurrentCamera and workspace.CurrentCamera.ViewportSize or Vector2.new(1280, 720)
	uiScale.Scale = math.clamp(math.min(viewport.X / 1280, viewport.Y / 860), 0.6, 1)
end
applyScale()
local cam = workspace.CurrentCamera
if cam then cam:GetPropertyChangedSignal("ViewportSize"):Connect(applyScale) end

local function tween(obj: Instance, info: TweenInfo, props: {[string]: any})
	TweenService:Create(obj, info, props):Play()
end

local function clickSfx()
	if not state.sfx then return end
	local s = Instance.new("Sound")
	s.SoundId = "rbxasset://sounds/electronicpingshort.wav" -- built-in Roblox sound, always valid
	s.Volume = 0.4
	s.Parent = SoundService
	s:Play()
	s.Ended:Connect(function() s:Destroy() end)
end

local function songroup(): Sound?
	return SoundService:FindFirstChild("Music", true) :: Sound?
end

local function toast(title: string, body: string, tone: string?)
	clickSfx()
	local t = TOAST_TPL:Clone()
	t.Name = "Toast"
	t.Visible = true
	TOASTS:FindFirstChildOfClass("UIListLayout", true) -- noop guard
	local stack = TOASTS:FindFirstChild("Stack")
	if not stack then
		stack = Instance.new("Frame")
		stack.Name = "Stack"
		stack.BackgroundTransparency = 1
		stack.Size = UDim2.new(1, 0, 1, 0)
		stack.Parent = TOASTS
		local layout = Instance.new("UIListLayout")
		layout.VerticalAlignment = Enum.VerticalAlignment.Bottom
		layout.Padding = UDim.new(0, 8)
		layout.Parent = stack
	end
	t.Parent = stack
	t.Title.Text = title
	t.Body.Text = body
	if tone == "good" then t.Stroke.Color = Color3.fromRGB(72, 199, 142) end
	if tone == "bad" then t.Stroke.Color = Color3.fromRGB(235, 87, 87) end
	t.GroupTransparency = 1
	tween(t, TweenInfo.new(0.25), {GroupTransparency = 0})
	task.delay(4.5, function()
		if t.Parent then
			local tw = TweenService:Create(t, TweenInfo.new(0.4), {GroupTransparency = 1})
			tw:Play()
			tw.Completed:Connect(function() t:Destroy() end)
		end
	end)
end

-- Panels: any Frame with an ancestor-named Open_<Name> button opens <Name>.
local function findPanel(name: string): GuiObject?
	local inst = GUI:FindFirstChild(name, true)
	if inst and inst:IsA("GuiObject") then return inst end
	return nil
end

local function setOpen(panel: GuiObject, open: boolean)
	if open then
		panel.Visible = true
		local sc = panel:FindFirstChildOfClass("UIScale")
		if not sc then sc = Instance.new("UIScale") sc.Parent = panel end
		sc.Scale = 0.92
		tween(sc, TweenInfo.new(0.22, Enum.EasingStyle.Back, Enum.EasingDirection.Out), {Scale = 1})
		table.insert(openStack, panel)
	else
		panel.Visible = false
		for i, p in ipairs(openStack) do
			if p == panel then table.remove(openStack, i) break end
		end
	end
end

local function anyOpen(): boolean
	return #openStack > 0
end

local function closeTop()
	local top = openStack[#openStack]
	if top then setOpen(top, false) end
end

-- Purchase prompts (granting is server-side; these only open Roblox dialogs)
local function productFor(key: string): any?
	for _, p in ipairs(ShopConfig.Products) do if p.key == key then return p end end
	return nil
end
local function passFor(key: string): any?
	for _, p in ipairs(ShopConfig.Passes) do if p.key == key then return p end end
	return nil
end

local function buyProduct(key: string)
	local spec = productFor(key)
	if not spec then return end
	if not spec.productId or spec.productId == 0 then
		toast("Not available yet", spec.name .. " needs a Product ID — the owner must create it in the Creator Dashboard.", "bad")
		return
	end
	MarketplaceService:PromptProductPurchase(LocalPlayer, spec.productId)
end

local function buyPass(key: string)
	local spec = passFor(key)
	if not spec then return end
	if not spec.gamePassId or spec.gamePassId == 0 then
		toast("Not available yet", spec.name .. " needs a Game Pass ID created in the Creator Dashboard.", "bad")
		return
	end
	MarketplaceService:PromptGamePassPurchase(LocalPlayer, spec.gamePassId)
end

-- Stat chips: server fires UpdateStats with a { key = value } table.
local function setChip(key: string, value: any)
	local chip = GUI:FindFirstChild("Chip_" .. key, true)
	if chip then
		local v = chip:FindFirstChild("Value")
		if v and v:IsA("TextLabel") then v.Text = tostring(value) end
	end
end

Remotes.onEvent("UpdateStats", function(stats: {[string]: any})
	for k, v in pairs(stats) do setChip(k, v) end
	onStats(stats)
end)

Remotes.onEvent("Notify", function(data: any)
	toast(data.title or "Notice", data.body or "", data.tone)
end)

Remotes.onEvent("ShowResult", function(data: any)
	local r = GUI:FindFirstChild("Result", true)
	if not r then return end
	r.Title.Text = data.title or "GAME OVER"
	r.Subtitle.Text = data.subtitle or ""
	if data.tone == "bad" then
		r.Title.TextColor3 = Color3.fromRGB(235, 87, 87)
	else
		r.Title.TextColor3 = Color3.fromRGB(140, 255, 170)
	end
	setOpen(r :: GuiObject, true)
end)

-- Global button router by naming convention.
for _, desc in ipairs(GUI:GetDescendants()) do
	if desc:IsA("TextButton") or desc:IsA("ImageButton") then
		desc.Activated:Connect(function()
			local n = desc.Name
			clickSfx()
			if n:sub(1, 5) == "Open_" then
				local target = findPanel(n:sub(6))
				if target then setOpen(target, not target.Visible) end
			elseif n == "Close" then
				closeTop()
			elseif n == "ResultOk" then
				local r = GUI:FindFirstChild("Result", true)
				if r then setOpen(r :: GuiObject, false) end
			elseif n == "Toggle_Music" then
				state.music = not state.music
				desc.Text = state.music and "ON" or "OFF"
				for _, s in ipairs(SoundService:GetDescendants()) do
					if s:IsA("Sound") and s:GetAttribute("IsMusic") then
						s.Volume = state.music and (s:GetAttribute("BaseVolume") or 0.5) or 0
					end
				end
			elseif n == "Toggle_Sfx" then
				state.sfx = not state.sfx
				desc.Text = state.sfx and "ON" or "OFF"
			elseif n == "Toggle_Shake" then
				state.shake = not state.shake
				desc.Text = state.shake and "ON" or "OFF"
			elseif n:sub(1, 11) == "BuyProduct_" then
				buyProduct(n:sub(12))
			elseif n:sub(1, 8) == "BuyPass_" then
				buyPass(n:sub(9))
			else
				onButton(n)
			end
		end)
	end
end

-- Loading screen dismissal: progress = real asset/content readiness heuristic.
task.spawn(function()
	local loading = playerGui:FindFirstChild("LoadingScreen")
	if not loading then return end
	local fill = loading:FindFirstChild("Fill", true)
	local steps = 0
	while steps < 10 and not game:IsLoaded() do
		steps += 1
		if fill then tween(fill, TweenInfo.new(0.15), {Size = UDim2.new(steps / 12, 0, 1, 0)}) end
		task.wait(0.18)
	end
	if fill then tween(fill, TweenInfo.new(0.2), {Size = UDim2.new(1, 0, 1, 0)}) end
	task.wait(0.35)
	local root2 = loading:FindFirstChild("Root")
	if root2 then
		tween(root2, TweenInfo.new(0.6), {GroupTransparency = 1})
	end
	task.wait(0.7)
	loading:Destroy()
end)

-- Genre-specific hooks (onStats(stats), onButton(name) must exist below this line)
%%HOOKS%%

print("[UI] controller ready")
`;
}
