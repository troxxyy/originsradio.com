# Liquid Glass UI

[Liquid Glass UI](https://liquidglass.onemorethink.dev/) by Bilal Abdullah Gürşen is distributed as source under the [MIT licence](./LICENSE). The [upstream repository](https://github.com/bilalgursen/liquid-glass) documents the rendering engine.

These three files are the unmodified GlassLayer dependency graph from the [official component registry](https://liquidglass.onemorethink.dev/r/liquid-glass.json), v3.4 Beta. The remaining widgets and UI SDK are not imported. To update, compare the registry files with the vendored copies, check the licence and run type checking and the public page tests. The SHA-256 of the registry used here is `268fa40daaace833f4a578231bed4da25943a378363a9b1ae89e5437371308ec`.

Origins keeps its existing semantic links, buttons and audio controls. The [integration](../OriginsGlass.tsx) loads the shared renderer after hydration. Only the home menu samples a bounded backdrop. Site navigation and the player use tinted material so they do not read the page content. The app owns its fallback styles. It needs no Tailwind 4 widget utilities.

Check the home menu with normal motion, reduced motion, data saving, JavaScript disabled and WebGL2 blocked. With normal motion and WebGL2, the glass host should have a decorative canvas and the `data-glass-ready` attribute. The CSS controls must keep their dimensions, contrast and focus rings in every case. Changing motion settings must not replace the playing audio element.
