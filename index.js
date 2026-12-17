(() => {
  const storage = vendetta.plugin.storage;
  const { findByProps } = vendetta.metro;
  const { React, ReactNative } = vendetta.metro.common;
  const { before } = vendetta.patcher;
  const { useProxy } = vendetta.storage;

  const defaults = {
    surfaces: true,
    borders: true,
    highlights: true,
  };
  for (const key in defaults) storage[key] ??= defaults[key];

  const radiusKeys = [
    "borderRadius",
    "borderTopLeftRadius",
    "borderTopRightRadius",
    "borderBottomLeftRadius",
    "borderBottomRightRadius",
  ];
  const flatten = ReactNative.StyleSheet.flatten;

  const glassColor = color => {
    if (typeof color !== "string") return color;
    const match = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(color);
    if (!match) return color;

    const alpha = match[2] ? parseInt(match[2], 16) / 255 : 1;
    if (alpha < 0.08) return color;
    const glassAlpha = Math.round(alpha * 0.78 * 255).toString(16).padStart(2, "0");
    return `#${match[1]}${glassAlpha}`;
  };

  const rewrite = style => {
    if (style == null) return style;
    if (typeof style === "function") {
      return state => rewrite(style(state));
    }

    const flat = flatten(style);
    if (!flat) return style;

    const radius = radiusKeys.reduce(
      (largest, key) => typeof flat[key] === "number"
        ? Math.max(largest, flat[key])
        : largest,
      0,
    );
    const isCircle =
      typeof flat.width === "number" &&
      flat.width === flat.height &&
      radius >= flat.width / 2 - 1;

    const extra = {};

    if (storage.surfaces && !isCircle && radius >= 6 && flat.backgroundColor != null) {
      extra.backgroundColor = glassColor(flat.backgroundColor);
      extra.borderRadius = storage.borders ? 18 : radius;

      if (storage.borders) {
        extra.borderWidth = 1;
        extra.borderColor = "#ffe6f0b8";
      }

      if (ReactNative.Platform.OS === "android") {
        extra.elevation = storage.highlights ? 4 : 2;
      } else {
        extra.shadowColor = "#ff8db38a";
        extra.shadowOffset = { width: 0, height: storage.highlights ? 5 : 3 };
        extra.shadowOpacity = storage.highlights ? 0.28 : 0.18;
        extra.shadowRadius = storage.highlights ? 12 : 8;
      }
    }

    return Object.keys(extra).length ? [style, extra] : style;
  };

  const patchArgs = args => {
    if (!args[1] || args[1].style == null) return;
    try {
      args[1] = { ...args[1], style: rewrite(args[1].style) };
    } catch {
      // Keep Discord rendering even if one unusual style cannot be inspected.
    }
  };

  const unpatches = [];

  const settings = () => {
    const { FormSwitchRow, FormSection, FormText } = vendetta.ui.components.Forms;
    const { ScrollView } = ReactNative;
    useProxy(storage);

    const row = (key, label, subLabel) =>
      React.createElement(FormSwitchRow, {
        key,
        label,
        subLabel,
        value: storage[key],
        onValueChange: value => (storage[key] = value),
      });

    return React.createElement(
      ScrollView,
      { style: { flex: 1 } },
      React.createElement(
        FormSection,
        { title: "Pink Liquid Glass" },
        row("surfaces", "Frosted surfaces", "Adds translucent pink glass to cards and inputs."),
        row("borders", "Glossy rim", "Adds a soft white-pink rim and larger rounded corners."),
        row("highlights", "Gloss highlights", "Adds stronger highlights and shadows."),
      ),
      React.createElement(
        FormText,
        { style: { padding: 16, opacity: 0.7 } },
        "Enable the matching Girly Strawberry theme for the complete effect.",
      ),
    );
  };

  return {
    onLoad() {
      const runtime = findByProps("jsx", "jsxs");
      if (runtime) {
        unpatches.push(before("jsx", runtime, patchArgs));
        unpatches.push(before("jsxs", runtime, patchArgs));
      }
      unpatches.push(before("createElement", React, patchArgs));
    },
    onUnload() {
      for (const unpatch of unpatches.splice(0)) unpatch();
    },
    settings,
  };
})()
