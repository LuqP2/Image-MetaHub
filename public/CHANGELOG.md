# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.25.0] - [2026-12-27]

### Added

- **Library Activity**: See which folders are queued, follow indexing progress, and retry failed folders individually. Pause and resume background indexing from the Library.
- **Library Backups**: Create and restore local backups from Settings → Library. Backups cover Library data such as annotations, metadata edits, and automation rules.

### Improved

- **Library Storage Rebuilt on SQLite** — Rebuilt the Library’s data storage around a local SQLite database, strengthening how tags, ratings, notes, and metadata edits are saved and protected, with integrated backup and recovery.
- **Library Startup**: Previously indexed folders load from cache while the app checks for file changes in the background. Large libraries use a lighter check when the existing cache can be reused.
- **Remember Expanded Library Folders**: The Library restores expanded folders and subfolders when you reopen the app. Newly indexed folders start collapsed.

### Changed

- **Unified 7-Day Pro Trial**: Start a seven-day Pro trial on Windows, macOS, or Linux. Windows Setup and Portable share the same trial and expiration on the same machine. Internet access is required to start or recover the trial, and trial access works offline afterward. This update replaces the previous local trial, so Free users can start a new seven-day trial even if their previous trial expired. Existing paid licenses remain valid.

### Fixed

- **Library Cache Recovery**: Cache rebuilds preserve Library annotations and metadata edits. Startup checks also preserve cached entries when the app cannot verify that their files were deleted.
- **Auto-Tag Removal**: Auto-tags you remove stay removed when you rename, move, or copy a file through the app.
- **Detached Viewer Metadata Editing**: Restored the ability to edit an image's metadata overrides from a detached viewer.

## [0.24.2] - [2026-12-14]

### Added

- **Synchronized Video Comparison**: Added Lock Sync in Video Compare to play, pause, seek, and adjust playback speed across compared videos together with automatic drift correction. When comparing videos of different lengths, locked playback pauses at the end of the shortest clip and offers a Continue longer videos action to keep playing the remaining clips.
- **Video Compare Scrub Wheel**: Added a collapsible Scrub Wheel to Video Compare with horizontal dragging, mouse-wheel scrubbing, adjustable sensitivity using Ctrl, `0.1s` step buttons, keyboard stepping, play/pause controls, and centisecond time readouts. It controls all synced clips together when Lock Sync is enabled, or the selected video when unlocked.
- **Image Viewer Jump-to-Image Navigation**: Click the position indicator (`1 / N`) in the Image Viewer or detached viewer windows to enter an image number and jump directly to that item in the current list.
- **Prompt Library Folder Tabs & Manual Order**: Replaced the folder dropdown with horizontal folder tabs and added drag-and-drop organization to reorder folders, move prompts directly onto folder tabs, and arrange prompts in a persistent Manual order inside individual folders and Unfiled.
- **Canvas Arrow Rotation, Labels & Adjustable Callouts**: Arrow shapes on Canvas can now be rotated freely to any angle using a drag handle and support inline text labels and styling. Callout shapes now include draggable handles to reposition both the pointer base along any edge and the pointer tip.

### Improved

- **Video Seeking, Frame Stepping & Playback Speed Controls**: Upgraded video timelines in the Image Viewer, Library preview sidebar, and Video Compare with smooth sub-second scrubbing, centisecond time displays, keyboard stepping (`Left`/`Right` by `0.1s`, `Shift` + arrow by `1s`, `Home`/`End`), and playback speed options (`0.5×`, `1×`, `1.5×`), with slideshow video timing adjusted for the active speed. Use `<` and `>` in the Image Viewer and Video Compare to pause and step backward or forward by one frame, including synchronized stepping when Lock Sync is enabled. Video Compare panes now share unified inline playback controls including mute, volume, speed, Picture-in-Picture, and fullscreen.
- **Canvas 3D Framing & Custom Thumbnails**: Set thumbnail view is now supported for external 3D assets on Canvas, with the Use this view as thumbnail action moved to a dedicated footer bar shown only when editing a thumbnail view. Improved 3D camera framing so Fit frames the model from the current angle while Reset Camera restores the default view.
- **Selective Metadata Cache Migrations**: Metadata parser updates no longer require rebuilding otherwise compatible library caches. Only files identified as potentially affected by specific parser changes are automatically reprocessed in the background, preserving existing metadata and keeping libraries accessible during updates. Migration progress is displayed in the Library footer, with controls to cancel and resume processing.
- **Library Refresh & Search Responsiveness**: Metadata enrichment results now become available progressively during library refreshes, with visible processing progress. Search indexes receive incremental updates instead of rebuilding the entire searchable dataset when only a subset of records changes, improving responsiveness in large libraries.

### Fixed

- **ComfyUI Native Video & Prompt Enhancer Metadata**: Added metadata extraction for ComfyUI native video exports (`SaveVideo`, `SaveWEBM`, `CreateVideo`), including MP4 container `prompt`, `workflow`, and `comment` tags as well as LTXV/LTX-2, MiniMax Hailuo/H3, ByteDance2, and Wan API video nodes. Fixed prompt enhancer system instructions overriding the original user prompt, resolved workflow links by target input slot, and ensured actual video dimensions take precedence during indexing. Previously indexed files identified as affected are automatically reprocessed to recover missing or incorrect metadata.
- **Detached Viewer Window Placement**: Fixed detached image viewer windows not reliably restoring to their last display, position, size, and maximized state across openings, macOS window reuse, and application restarts, and prevented unrelated settings writes from overwriting saved placement.
- **Canvas PNG Export Bounds**: Fixed rotated arrows and extended callout pointers being clipped when exporting Canvas boards as PNG images.
- **Localized Library Control Layout**: Fixed Library footer controls and the Advanced Filters sidebar header overlapping or clipping at narrow window widths, especially with longer localized labels.
- **AutoWatch Large Library Appends**: Fixed AutoWatch becoming sluggish when appending newly detected files to large libraries by using exact UTF-8 cache chunk byte budgets, avoiding reads of oversized tail chunks, and removing redundant full-library lookups during lineage updates.

## [0.24.1] - [2026-12-07]

### Added

- **Image Notes**: Add, edit, and delete notes in the image viewer, and find images by their notes in Library search. You can also restore notes embedded in the original image.
- **Configurable ComfyUI Workspace Sidebars**: Added an optional, resizable right sidebar alongside the existing left sidebar. Each panel can independently display Library, Prompts, or Models, preserving its own active tab, filters, search, and scroll position. Browse reference images on one side while composing prompts or accessing model trigger words on the other.
- **Video Comparison**: Compare videos side by side with independent playback and seeking controls, including mixed image and video selections. Use Play All to start the compared videos together in the main or detached comparison window.
- **Canvas Shapes & Web Shortcuts**: Added callout boxes and directional arrows with customizable appearance. Drag XML `.webloc` shortcuts for HTTP or HTTPS URLs from macOS Finder onto Canvas to create Link Cards.
- **Canvas Custom 3D Thumbnails**: Adjust the camera angle of individual 3D assets and save the current view as their Canvas thumbnail. Each asset card preserves its own camera configuration and can be reset to its default view.
- **Library Rating Sort**: Added a Highest Rated First sorting option, with unrated assets displayed last and rating order preserved when creating Smart Frames.

### Improved

- **ComfyUI Workspace Image Previews**: Hover over a Library thumbnail to see an image preview and its positive prompt beside the cursor while you scroll. Use the thumbnail menu to pin the preview and copy a longer prompt.
- **ComfyUI Workspace Library Controls**: Improved image selection controls and added quick deletion directly from Library rows, with a five-second inline Undo option.
- **Canvas Library Panel**: Favorite hearts and star ratings are now displayed directly on asset thumbnails, making it easier to identify preferred assets before adding them to a board.
- **Canvas Text Editing**: Text boxes now automatically expand to accommodate their content as you type. Empty boxes show placeholder text that disappears when you start editing.

### Fixed

- **ComfyUI Native Image Workflow Metadata**: Fixed incorrect or missing prompts in images generated using the official MOSS Image, Krea2 Turbo, and MiniMax H3 Image workflows. Image MetaHub now recovers the original user-submitted prompt when the embedded workflow contains it.
- **ComfyUI A1111 Style Prompt Metadata**: Added support for Enferlain's A1111 Style Prompt custom nodes, including saved prompt widgets and linked text inputs. Previously indexed images are automatically reprocessed to recover missing prompts.
- **ComfyUI Connection Indicator**: Fixed the connection status indicator disappearing from the application header when navigating away from the ComfyUI Workspace.

## [0.24.0] - [2026-11-24]

### Added

- **Multi-Language Support (9 Languages)**: Image MetaHub is now localized across English, Portuguese (Brazil), Spanish, Japanese, German, French, Korean, Simplified Chinese, and Traditional Chinese. Localization covers Settings, Library browsing and filters, the Image Viewer and Editor, Comparison, Canvas, Prompt Library, Model Manager, ComfyUI Workspace, Analytics, dialogs, and notifications. Switch languages under Settings → General, with automatic fallback to English when needed.
- **Canvas External Assets & Link Cards (Pro)**: Drag external images, videos, and 3D models directly from your file manager onto Canvas boards with persistent file references, relinking, and direct viewer inspection. Dropping URLs creates Link Cards with on-demand previews, and cards now support optional custom labels.
- **3D Viewer Directional Lighting**: Added azimuth and elevation lighting controls to the 3D model viewer so you can inspect surface details and shading from any angle.

### Improved

- **Integrated Explore & Library Navigation**: Integrated Explore directly into the Library workspace with an inline view switcher in the Grid toolbar and Explore header, removing the extra navigation bar and freeing vertical space.
- **UI & Theme Standardization**: Standardized themes, scrollbars, surfaces, and dialogs across Settings, Canvas, Model Manager, Prompt Library, Batch Export, File Transfer, and generation modals. Redesigned Library sidebar filters and unified the Image Modal layout for clearer, more consistent controls.
- **Canvas Connections & Library Panel (Pro)**: Added direction reversal, endpoint editing, automatic handle anchoring, orthogonal ("circuit board") routing, and adjustable label placement and size for connections. Improved the Canvas Library Panel with multi-line filename wrapping, subfolder filtering, and 3D model thumbnails.
- **3D Model Comparison Sync (Pro)**: Reworked synchronized camera controls in 3D Compare to use relative movement, allowing you to pause Sync, align models independently, and re-enable Sync without resetting their orientation.
- **Canvas Usability (Pro)**: Smart Frames are now created directly inside the current board. Added clearer dock tooltips and explicit On/Off states for media playback controls.
- **Batch Export Safety & Layout**: Standardized the Batch Export dialog and added destination validation to prevent exports from overwriting the original source file, including aliased or linked paths.

### Fixed

- **Canvas PNG Export**: Rewrote PNG export rasterization to avoid native hidden-window capture failures and ensured displaced node labels are included within the exported bounds.
- **Canvas External Media & Board Isolation**: Scoped external file authorization and media caching per board so external assets, EXR inspection, OBJ material libraries, and comparison sources load reliably without cross-board access. Relinking an external asset now refreshes it even when the path is unchanged, and reconnecting edges preserves stacked image endpoints.
- **3D Viewer Background**: Fixed background clearing issues in the 3D model viewer when changing themes or scenes.

## [0.23.1] - [2026-11-15]

### Fixed

- **Windows Drag-and-Drop**: Fixed a crash when dragging image thumbnails from the Library into external applications, including ComfyUI running in a web browser. Dragging now works seamlessly across external applications and internal destinations, including folders, Canvas, and the ComfyUI Workspace, while preserving multi-selection where applicable.
- **Linux Drag-and-Drop**: Fixed image thumbnails dragged from the Library into ComfyUI not being received on Linux, including Wayland environments. Native file dragging now starts immediately, using the same approach as the image viewer and Windows implementation. Internal drag-and-drop and multi-selection are preserved.
- **Image-to-Image Lineage**: Fixed missing source image thumbnails in the image viewer, including detached viewer windows. Source images can now be opened directly from lineage cards, even when they are outside the currently active Library filter.
- **ComfyUI Workflow Clipboard**: Fixed copying ComfyUI workflows from the image viewer and preview sidebar. The original embedded workflow is now copied to the clipboard, including when cached metadata has been compacted, preserving the original node graph and layout. Images without an original embedded workflow now display an appropriate error message.
- **ComfyUI Metadata**: Fixed missing prompts and incorrect seeds in images generated with Pixaroma nodes. Image MetaHub now reads the saved expanded prompt and the seed passed to KSampler.

## [0.23.0] - [2026-11-14]

### Added

- **Canvas (Pro)**: Introducing a dedicated visual workspace for creating reference boards, moodboards, and creative layouts. Arrange images, videos, 3D models, prompts, text, sticky notes, shapes, and connections on an infinite canvas. Explore your Library through Smart Frames with live queries, visual filter branching, intersections, differences, metadata groups, and interactive matrices. Create image stacks, group visually similar images, and use Prompt Cards to explore prompt variations and matching generations. Includes smart alignment guides, customizable backgrounds, inline video playback, 3D previews, multiple board tabs, undo/redo, automatic saving, editable board import/export, and high-resolution PNG export. Boards maintain references to original files, keeping your creative layouts connected to your Library.
- **Detached Comparison (Pro)**: Open Compare sessions in a separate desktop window and return to the main application without losing the current selection, layout, zoom, or metadata comparison state.
- **3D Model Comparison (Pro)**: Compare up to four assets, including 3D models and mixed image/model selections. An optional synchronized camera allows models of different scales to be inspected together with coordinated orbit, pan, zoom, and projection controls.
- **Prompt Library Folders**: Organize saved prompts and reusable blocks into dedicated folders. Create, rename, and delete folders, move individual items or multiple selections, and preserve folder organization through JSON import and export.
- **3D Model Texture Maps**: Automatically associate texture maps with their corresponding 3D models using 3D Saver metadata or recognized filename suffixes. A new collapsible Texture Maps section provides direct access to associated maps, with an optional setting to hide them from normal Library browsing.
- **Find Related Images**: Find all images generated during the same session or on the same date directly from the Grid, Table, and image viewer context menus. Results include a removable filter showing the matching date or time range and image count.
- **Library Annotation Backup**: Added a new Backup section under Settings → Library to export saved image tags, favorites, and unused manual tags to a JSON file, providing a portable backup of your Library organization.
- **Extended Pro Trial**: Users with an expired Pro trial or less than three days of trial access remaining automatically receive 72 hours of Pro access to explore Canvas and the other new features in this release.

### Improved

- **ComfyUI Workspace**: Redesigned the Workspace around a unified, resizable sidebar with Library, Prompt, and Models tabs. Browse and search your Library directly from the Workspace using filenames, paths, and generation metadata, with search and scroll position preserved when switching tabs. Includes image prompt tooltips, consistent card styling, and direct access to image inspection and workflow actions.
- **Library Pagination**: Added a 500-item page size option and persistent page size selection across application restarts.
- **Library Cache Management**: Clearing the Library cache now displays progress throughout cache removal, reloading, and indexing. Images awaiting metadata extraction display their indexing status instead of prematurely reporting missing metadata.
- **File Transfer Workflow**: Move To and Copy To remember the previously selected destination, expanded folders, and scroll position during the current application session.
- **Library Query Engine**: Unified filtering, sorting, and metadata matching across browsing and background search operations for more consistent results.
- **LoRA Metadata Display**: LoRA names and their corresponding weights are now displayed in separate rows for improved readability.
- **Image Viewer Controls**: The Reject Candidate action adapts to narrower viewer layouts without overflowing the annotations panel.
- **Auto-Tag Management**: Auto-tags can now be managed directly from the Library sidebar, with context menu actions and bulk removal. Sidebar tag management is more consistent across manual and automatically generated tags.
- **Prompt Bookmarks**: Replaced the Save Prompt button with a compact bookmark icon alongside the Prompt label in the image viewer and preview sidebar, making it easier to save prompts without taking up additional space.
- **Application Header**: Streamlined the main header with reduced height, cleaner workspace navigation tabs, and simplified utility controls, providing more vertical space for the Library and other workspaces.

### Changed

- **Electron Runtime**: Updated Electron from 38.8.6 to 45.3.1.
- **macOS System Requirements**: macOS 13 Ventura or later is now required. macOS 12 Monterey is no longer supported following the Electron upgrade.
- **Dependency Updates and Security**: Updated core dependencies, including Transformers.js and Archiver, addressing all reported production dependency vulnerabilities while maintaining local AI inference and ZIP export functionality.

### Fixed

- **Windows AutoWatch Reliability**: Fixed application freezes when enabling AutoWatch on large libraries. Native recursive folder monitoring and asynchronous inventory processing maintain responsiveness while detecting new, renamed, modified, and deleted files.
- **AutoWatch Linked Folders and Permissions**: Improved monitoring of Windows junctions and linked folders, including target changes and folder replacements. Permission errors no longer interrupt monitoring or incorrectly remove existing Library entries.
- **Compare Zoom and Navigation**: Fixed Reset Zoom, incorrect mouse-wheel zoom positioning, and inaccessible areas when panning enlarged images. Images remain centered when zoomed below fit, and disabling synchronized zoom preserves the current view.
- **Compare Visual Analysis**: Fixed Loupe, Edges, and Difference Map failing with cross-origin canvas errors when analyzing local images.
- **OpenEXR Viewer Controls**: Fixed navigation hit areas interfering with EXR color-management, exposure, and other viewer controls.
- **Generation Seed Precision**: Fixed loss of precision when processing large generation seeds, preserving their exact values during metadata extraction, indexing, and grouping.
- **Library Cache Recovery**: Fixed incomplete restoration of previously indexed images when resuming an interrupted Library cache rebuild.
- **Library Tag Counts**: Fixed stale tag counts and tags remaining visible in the sidebar after their associated images were deleted. Tag counts now stay synchronized with the indexed Library.
- **User Preferences and Data Preservation**: Fixed a potential data loss issue where database-opening or annotation-loading errors could trigger automatic deletion of the shared preferences database. Existing user preferences and annotations are now preserved when these errors occur.
- **ComfyUI Embedded Workflows**: Fixed failures when opening workflows from images with compacted metadata. Embedded workflows are now rehydrated and the original UI graph is preferred when loading them into the ComfyUI Workspace.

## [0.22.1] - [2026-10-22]

### Added

- **OpenEXR / OpenColorIO Support**: Added support for browsing, organizing, and previewing `.exr` files throughout the Library, image viewer, detached viewer, and comparison tools. Includes color-managed previews with ACES 1.3, ACES 2.0, and custom OCIO configurations; global and per-folder color profiles; non-destructive exposure adjustments; multipart EXR inspection; render passes and individual channels; and high-resolution region previews when zooming. The optional component can be installed from Settings → General → Optional components and works offline after installation.

### Improved

- **ComfyUI Workspace Layout**: Moved navigation and connection controls into the main application header, removed redundant workspace footer content, and added direct access to the generation queue with a pending-job indicator. The streamlined layout provides more vertical space for ComfyUI workflows.
- **Prompt Library Preview Images**: Added the ability to attach, replace, and remove preview images directly from saved prompt and block details. Choose images from the Library using a searchable picker with filename, prompt, and model matching.
- **Prompt Library Inline Editing**: Titles, categories, tags, and notes can now be edited directly from the details panel without opening the full editor. Added searchable category and tag selectors with inline creation, streamlined preview controls, and a dedicated content editing action.
- **macOS Update Notifications**: Updated the macOS update flow to open GitHub Releases directly, allowing users to download and install the latest DMG manually. Update notifications now clearly indicate when manual installation is required.

### Fixed

- **Library Scroll Position**: Fixed unwanted scroll resets when new files are detected by folder monitoring. Background additions no longer interrupt browsing or return the Library to the beginning. Navigation and filter changes, including new visual searches, continue to reset the position appropriately.
- **Library Multi-Selection Preview**: Fixed the preview sidebar not following the most recently Ctrl-clicked or Cmd-clicked image when selecting multiple items.
- **ComfyUI ClownsharKSampler Metadata**: Fixed positive prompt, negative prompt, and model extraction from RES4LYF `ClownsharKSampler` and `ClownsharKSampler_Beta` workflows. Improved tracing through linked text inputs and Krea2 conditioning nodes while preventing unrelated or disabled samplers from overriding the correct metadata.
- **Prompt Preview Picker**: Fixed missing thumbnails when choosing preview images and ensured Safe Mode filtering and sensitive-image blurring are respected.

## [0.22.0] - [2026-10-17]

### Added

- **Reusable Prompt Blocks and Templates (Pro)**: Expanded the Prompt Library with reusable text blocks, prompt composition, and fillable templates. Combine positive and negative prompts, arrange blocks with drag-and-drop, insert multiple saved items, and preview the final result. Block instances preserve their content independently of later changes to the originals.
- **Prompt Library Organization**: Added tags, favorites, notes, advanced filters, bulk actions, exact and similar duplicate detection, and JSON / `styles.csv` import and export.
- **ComfyUI Workspace Context Tools (Pro)**: Added Image, Prompts, and Models tabs to the Workspace sidebar. Browse saved prompts and blocks, compose new prompts, access model trigger words, and send text directly to compatible fields in selected ComfyUI nodes.
- **ComfyUI Prompt Drag-and-Drop (Pro)**: Drag saved prompts, blocks, or composed text directly into ComfyUI node fields. Drop to append text, or hold Shift while dropping to choose between Add and Replace.
- **Find Images from Prompts**: Find matching Library images directly from saved prompts and blocks, including text fragments embedded within longer generation prompts.

### Improved

- **Prompt Library Experience**: Redesigned browsing and editing with list and grid views, a dedicated details panel, inline tag editing, searchable multi-item selection, reusable block suggestions, and a live composition preview. Unsaved drafts are preserved while navigating between library sections.
- **ComfyUI Workflow Integration**: Save selected node text directly as prompts or blocks, append or replace existing node text, and preserve workflow history with undo/redo support. Compatible actions provide immediate feedback and protect against overwriting changed node values.
- **Ayu Themes and Branding**: Added Ayu Light and made the Ayu theme family the default for system appearance. Refreshed application logos and icons, with improved contrast across light themes and workspace controls.
- **Library Navigation and Controls**: Stabilized the main navigation layout, introduced text-only section tabs, consolidated Library toolbar actions, and made active filters more compact.
- **Model Manager Visibility**: Added the ability to hide models from the main catalog and Workspace sidebar. Hidden models are also excluded from automatic update checks and notification counts.

### Changed

- **Source Code Licensing**: Updated the project's current source license from MPL 2.0 to PolyForm Perimeter 1.0.1. Previously distributed versions retain their original license grants.

### Fixed

- **Large Library Processing and Recovery**: Metadata enrichment now saves progress incrementally, reducing lost work after interruptions. The main application window can recover from renderer crashes or out-of-memory failures and resume unfinished processing from saved checkpoints.
- **ComfyUI MiniMax H3 Metadata**: Added support for extracting prompts, model information, and generation parameters from MiniMax H3 workflows, including multiframe configurations and linked conditioning nodes.
- **ComfyUI Disconnected Samplers**: Fixed incorrect or missing metadata when disconnected sampler nodes appeared after the active generation sampler in a workflow.
- **Prompt Preservation**: Fixed handling of negative-only prompts and edited shadow metadata when saving or composing prompts, preserving available source and generation information.

## [0.21.0] - [2026-10-08]

### Added

- **Model Manager (Pro)**: Introducing a dedicated workspace for managing local LoRAs, checkpoints, and other AI models. Organize your collection with covers, favorites, tags, notes, and custom metadata; identify models through Civitai or link them to Hugging Face; track new releases and file changes; inspect models in a detachable window; find associated images in your Library; and manage storage with duplicate detection and file removal.
- **Masonry Grid Layout**: Added an optional Library layout that displays thumbnails at their original aspect ratios, with virtualized scrolling, grouping, keyboard navigation, and multi-selection.
- **Extended Pro Trial**: Users whose original Pro trial has expired can activate an additional three days to explore the latest features. The one-time offer is optional and starts only when activated.

### Improved

- **Detached Viewer**: Added an option to reuse a single viewer window when opening different images, instead of creating multiple windows. Available under Settings → Viewer → Behavior.

### Fixed

- **Detached Viewer Reliability**: Fixed issues with failed or interrupted window launches, image selection synchronization, and reopening viewers.
- **macOS Large Library Monitoring**: Fixed file descriptor exhaustion when monitoring large libraries, which could prevent detached viewer windows from opening.

## [0.20.1] - [2026-10-04]

### Improved

- **Detached Viewer Navigation**: Added visible previous and next controls to detached viewer windows. Navigation now keeps the Library's active image, card highlight, and preview sidebar synchronized with the image currently being viewed.
- **Smart Library Cluster Restore**: Saved clusters are now detected earlier during startup, with a loading state shown while they are being restored instead of briefly presenting an empty cluster view.

### Fixed

- **Detached Viewer Lifecycle**: Opening another image while a detached viewer is already open or still loading is now handled reliably. Delayed viewer windows no longer steal focus, closing the active viewer returns cleanly to the Library, and the Library remains on the last image viewed.
- **Detached Viewer Favorites**: The favorite heart now immediately reflects the actual saved favorite state instead of appearing inverted until the viewer is refreshed.
- **Smart Library Cluster Persistence**: Saved clusters now restore correctly when new images have been added since the cache was created, while still rejecting stale clusters when previously indexed image metadata has changed. Cluster restoration also completes correctly for empty libraries and libraries without clusterable prompts.

## [0.20.0] - [2026-09-28]

### Added

- **Expanded Theme Library**: Added ten new dark themes — Ayu, Catppuccin, GitHub, Matrix, Monokai, Oscurange, Raycast, Solarized, Temple, and Tokyo Night — with a compact theme dropdown in Appearance settings.
- **Single-Image Auto-Tag**: Auto-Tag is now available directly from the Image Modal. Regenerate cycles through additional valid candidates, and generated tags are persisted with the image.
- **Image Curation Shortcuts**: Rating shortcuts `1–5` are now configurable in Settings → Shortcuts, `0` clears a rating, and `X` toggles a reversible Reject Candidate tag. These actions work from the Image Modal and Grid, including multi-selection.

### Improved

- **Auto-Tag Quality**: Auto-Tag now works with meaningful prompt fragments instead of isolated words, preserving concepts such as multi-word subjects, environments, lighting, and composition. Weighting syntax, LoRA references, common quality boilerplate, incomplete phrases, and instruction-like fragments are filtered out before ranking.
- **Workflow Inspector Layout**: Embedded node positions are preserved when usable. A new Organize Nodes action creates a compact preview layout, while Restore Layout returns to the original embedded positions without modifying the stored workflow.
- **Active Filters**: Active filter chips now live exclusively in the Grid toolbar instead of being duplicated in the sidebar. The current folder scope is shown as its own chip and can be cleared independently from other filters.

### Fixed

- **Smart Library Cluster Persistence**: Generated clusters now restore correctly after restarting the app, including during startup metadata hydration. Cluster caches are no longer discarded by unrelated parser-version changes or image ordering differences.
- **ComfyUI Qwen Image 2.1 Metadata**: Positive and negative prompts are now recovered from Qwen Image 2.1 workflows, including negative conditioning routed through `CFGGuider`.
- **Detached Viewer on macOS**: Closing and reopening the detached viewer now reuses the existing viewer correctly instead of leaving it unable to reopen.
- **Image Modal Closing**: Added explicit Back / Close controls to the in-app Image Modal while preserving `Esc` behavior.

## [0.19.3] - [09-12-2026]

### Added

- **Prompt Library**: Save prompts from your library into a dedicated collection, then search, sort, copy, remove, or jump back to the source image. Random lets you rediscover saved prompts with their positive and negative text and source preview.
- **Image Provenance**: Added a read-only provenance view for inspecting available source and lineage information, with on-demand SHA-256 fingerprinting and copyable provenance summaries.

### Improved

- **Image Viewer Navigation**: Arrow-key navigation is more responsive, with better neighboring-image preloading and smoother browsing while moving quickly through images.
- **Viewer Zoom**: Choose Fit or 1:1 as the default image zoom. Images configured for 1:1 open directly at their native zoom, and mouse-wheel zoom uses more consistent increments.
- **ComfyUI Workspace Navigation**: Viewer navigation from the ComfyUI workspace follows the workspace's newest-first order independently from the main Library sort and stays current as new images arrive.
- **Library Startup and Refreshing**: Library caches remain valid across launches when their parser version matches, while startup enrichment and background refreshes perform fewer unnecessary recomputations.
- **Thumbnail Loading**: Failed thumbnail decodes are cached for the current file version, avoiding repeated decode attempts while browsing.

### Fixed

- **ComfyUI Krea2 Workflows**: Prompt, negative prompt, and LoRA extraction follows the executed Krea2 workflow route, including grounded encode nodes and switch-based workflows.
- **Detached Viewer on macOS**: Packaged viewer windows load application paths containing spaces or Unicode characters correctly.
- **3D Model Preview**: Switching between 3D models recreates the preview for the currently selected item.
- **Library Cache Persistence**: Compatible parser caches are reused on subsequent launches instead of triggering a full library reindex.
- **ComfyUI Workspace Thumbnails**: Single-clicking a thumbnail opens it in the workspace inspector, while double-clicking or pressing Enter opens the configured full viewer and keeps the workspace active.
- **Detached Viewer Deletion**: Deleting the current image advances directly to the next available image in the same viewer window.
- **Image Grid Deletion**: The image-grid context menu includes Delete, applying to the clicked image or the current multi-selection.
- **Light Mode and Viewer Themes**: Text, headings, surfaces, and viewer actions maintain appropriate contrast across Light, Dark, Dracula, Nord, and Ocean themes.

## [0.19.2] - [2026-08-27]

### Improved

- **Bundled Dependencies**: Updated bundled dependencies with the available non-breaking security fixes while keeping the current Electron version unchanged.
- **Viewer Theme Consistency**: Improved Light Mode contrast and visual hierarchy across the Image Modal, Image Preview sidebar, main sidebar, and Support / License settings, with clearer A1111 and ComfyUI actions and theme-aware surfaces for Dark, Dracula, Nord, and Ocean.

### Fixed

- **ComfyUI Workspace Thumbnails**: Single-clicking a thumbnail now opens it in the workspace inspector, while double-clicking or pressing Enter opens the full image viewer according to the configured inline or detached viewer setting without returning to the Library grid.
- **Detached Viewer Deletion**: Deleting the current image now advances to the next available image without closing, flashing, or reopening the detached viewer window.
- **Image Grid Deletion**: Added a Delete action to the image grid context menu, applying to the clicked image or the current multi-selection.
- **Light Mode Image Preview**: The preview title, file name, and metadata section headings now remain readable against the preview panel when using Light Mode.

## [0.19.1] - [2026-08-26]

### Added

- **Stripe Billing for Pro Plans**: Added production billing support for Monthly, Annual, and Lifetime purchases through Stripe, with automatic license provisioning and email delivery.
- **Subscription License Lifecycle**: Monthly and Annual licenses now follow their paid-through period automatically. Renewals extend access from paid invoices, while cancellations or payment failures do not cut off time that has already been paid for.
- **Refund Handling**: Full refunds now automatically revoke affected Lifetime purchases or the matching paid subscription period, with safe recovery when a refund later fails or is reversed.

### Improved

- **Playback Controls**: Repeat modes now show their current Off, All, or 1 state directly in the player.
- **License Delivery Reliability**: Stripe events and license emails are processed idempotently with durable retries and recovery safeguards, reducing the risk of duplicate licenses, duplicate delivery, or out-of-order billing events changing entitlement incorrectly.

### Fixed

- **Detached Viewer on macOS**: Separate viewer windows now load packaged file paths containing spaces or Unicode correctly.
- **Viewer Navigation After Deletion**: Deleting the current file now advances to the next available item even if the active filter or scope changed while the viewer was open, including in detached viewer windows.
- **3D Viewing**: Switching models no longer lets stale WebGL cleanup clear the active viewer, controls remain accessible outside the model viewport, errors stay readable, and OBJ/GLTF/FBX cards use stable placeholders instead of starting WebGL previews in the grid.
- **Startup Library State**: The library no longer flashes a false “no images match” state while its initial data is loading.
- **Krea2 Prompts**: MetaHub Save Node payloads containing `False` now recover the actual prompt from the embedded ComfyUI workflow.

## [0.19.0] - [2026-08-20]

### Added

- **Find Similar — Local Visual Search**: Added opt-in, fully local visual similarity search, including for images without generation metadata. Model download is a separate explicit action; indexing is resumable, supports optional WebGPU acceleration with WASM fallback, and covers the 2,000 newest images on Free or the full library on Pro. Experimental text-to-image queries remain separate from deterministic metadata search.
- **3D Model Library**: Added initial support for indexing, filtering, thumbnailing, viewing, and exporting GLB, GLTF, OBJ, FBX, and STL models, with Image MetaHub sidecars for formats that cannot embed the metadata.
- **Native Viewer Windows**: Images can now open in separate desktop windows with always-on-top, drag-and-drop, navigation, editing, metadata, and generation actions. Settings → Viewer → Behavior can restore the legacy in-app viewer.

### Improved

- **Portable Windows Build**: Added a dedicated Portable executable that keeps settings and caches beside the app, separate from the standard Windows installation.
- **License Activation**: Pro activation now uses signed IMH2 certificates verified by the desktop app, while lifetime licenses remain usable offline after activation. Historical license keys require a reissued IMH2 key.

### Fixed

- **Dates on Network Shares**: Files on SMB/CIFS shares no longer appear as December 31, 1969 when creation time is unavailable. Sorting, grouping, and the viewer now fall back to modification time, and existing cached entries are corrected on load.
- **Desktop File Actions**: Restored direct Show in Folder actions, preserved original timestamps when copying or moving files, and added an explicitly confirmed permanent-delete fallback when the Recycle Bin is unavailable.
- **ComfyUI EXIF Metadata**: JPEG and WebP exports with canonical ComfyUI workflow/prompt data are no longer misidentified as A1111 when a `parameters` field is also present, while empty graphs now fall through to `UserComment` and `Parameters` metadata.
- **Packaged MP4 Metadata**: Restored basic MP4 dimensions and duration when `ffprobe` is unavailable in the packaged app.
- **CLI Metadata Parsing**: Restored CLI parsing after the metadata engine's module boundary caused ESM/CJS loading failures.
- **Card View Preview**: Opening the preview sidebar no longer moves the focused card out of view when the grid reflows.

## [0.18.1] - 2026-08-01

### Added

- **Auto-play Toggle**: A new Settings → Viewer → Playback option controls whether videos and audio start playing as soon as they open. It stays on by default; turning it off means the media viewer waits for you to press Play, both when opening a file and when moving to another one with the navigation arrows.
- **Repeat Modes and Shuffle**: The video player now supports three repeat modes (off, repeat all, repeat one) plus shuffle playback. Like VLC, repeat controls whether playback continues, while shuffle controls the playback order. Both settings are remembered, and slideshows are unaffected.

### Improved

- **Deleting Images**: Deleting one file could freeze the app for ~25 seconds on a large ComfyUI library, and the grid and viewer stayed unresponsive the whole time. Deleting now takes a fraction of a second on the same library, and no longer gets slower as the library grows: the folder cache is no longer rewritten around the removed entry, which is instead marked as gone and cleared out for good in a single pass once enough images have been deleted, or the next time the folder is reindexed. Cache chunks are also capped by size instead of only by entry count.
- **Cache File Size**: Cached entries no longer duplicate large raw metadata alongside its parsed form; the full text is re-read from the file when you open the metadata or workflow views. Applies as folders are reindexed.
- **New Images While Watching a Folder**: Adding, removing or enriching images no longer re-runs the whole filter and sort pipeline per event, so generating into a watched folder doesn't drop frames or block scrolling.
- **Search Responsiveness**: Search text is computed once per image and reused instead of rebuilt on every keystroke.
- **Image Lineage Rebuilds**: Lineage is no longer written to disk mid-interaction — rebuilds are coalesced and saved once things go quiet.
- **Viewer Navigation**: Moving between images in the viewer no longer flashes a low-resolution thumbnail or a loading placeholder before the full image lands. The neighbouring images — two ahead in the direction you're browsing, one behind — are now read and fully decoded in the background while you look at the current one, so stepping onto them is immediate. The viewer previously only worked out a neighbour's file path in advance, which left the actual read and decode to happen at the moment you pressed the key. Holding an arrow key still scrubs through previews, and any image that hasn't been prepared yet behaves as before.

### Fixed

- **Video Controls Click Targets**: Fixed the play/pause, mute, volume and loop controls near the edges of the video player triggering next/previous navigation instead of their own action, because the navigation hover zones painted on top of them.
- **Copy Metadata to Clipboard**: Fixed "Failed to copy..." errors on Copy Prompt, Copy Negative Prompt, Copy to A1111/ComfyUI and other clipboard actions that could occur after clearing the library cache or reindexing a folder, until the app was restarted. Text copies now go through Electron's native clipboard API, the same way image copies already did, instead of the browser API that could lose focus after a reload.

## [0.18.0] - 2026-07-21
 
### Added
 
- **Unified Explore Surface**: Model View, Smart Library and Collections are replaced by a single Explore workspace with Models / Clusters / Collections dimensions and card-based drill-in. Opening a card scopes the Library grid to it, shown as a dedicated chip in Active Filters that stays combinable with every other filter.
- **Classic Mode**: A new Settings → Appearance toggle restores the old Model View / Smart Library / Collections / Node View labels as shortcuts into Explore, for anyone who prefers the previous navigation.
- **ComfyUI Nodes Filter**: Node View is retired in favor of a multi-select "ComfyUI Nodes" filter in the sidebar's Generation Parameters, combinable with every other filter and the active scope instead of being a separate screen.
- **Header Tools Menu**: Automation rules and Auto-tag library moved into a new header "Tools" menu, since they're library-wide operations rather than tied to a specific collection or cluster.
- **Live Generation Preview**: The Queue now shows a live, KSampler-style preview image that updates step-by-step during ComfyUI generation — both for generations started from MetaHub's own workspace and from the embedded ComfyUI UI. The preview/output image box can be dragged taller for portrait images, and the size is remembered across sessions.
- **Run Current Workflow**: Added a "Run" button to the top of the Queue that queues whatever workflow is currently loaded in the embedded ComfyUI workspace, so you can trigger a generation from anywhere in the app.
- **First-Class AVIF Metadata**: Added AVIF discovery, Chromium-backed previews and thumbnails, dimensions, ComfyUI XMP prompt/workflow parsing, legacy AVIF EXIF compatibility, CLI parsing, bounded full-file fallback for late XMP, metadata stripping, and metadata-preserving AVIF export. Exports keep the full prompt and workflow graph in standard ComfyUI XMP fields, while MetaHub's own tags, notes, attribution and an extracted parameter snapshot (model, seed, steps, cfg, sampler, scheduler, negative prompt) live in a compact private extension. Thanks to @austintraver.

### Improved
 
- **Group By Model/Cluster**: Sort Order and Group By moved from the sidebar to the persistent grid footer, with new Group By options for checkpoint model and cluster.
- **Reparse Metadata Performance**: "Reparse Metadata" no longer rewrites the entire folder cache for a single image, so it stays fast regardless of library size. It patches only the cache chunk(s) that hold the reparsed images instead of re-serializing every entry, and uses a persistent id→chunk index to read just the target chunk directly rather than scanning the whole cache — a big win on large ComfyUI libraries where each chunk can be tens of MB. The index is validated on every use and rebuilt automatically if the cache changed, so it never serves stale data.
- **Compare Mode Metadata Panels**: Metadata panels in Compare now expand and collapse together and scroll in sync, so one click reveals every image's metadata. Simplified the Standard/Diff toggle and fixed the Flicker view mode, which was rendering both images stacked instead of alternating.
- **Library Toolbar**: Added a Back button that returns to the matching Explore dimension from a drill-in scope, and moved the Library Tools menu and Analytics button out of the global header into the library toolbar.
### Fixed
 
- **A1111 Sampler/Schedule Parsing**: Fixed the Sampler value being written to the Schedule field instead of Sampler, which left the Generation Details pane showing the sampler name under the wrong heading.
- **Group By Navigation**: Fixed the Group By date/session calendar getting stuck on the active month, and Jump to Group requiring two clicks to scroll correctly on the first try.
- **Light Theme Contrast**: Fixed accent-colored text that stayed light in the light theme and washed out — the update dialog's download-error message, the active Settings navigation item, and the startup-verification info box are now readable. These colors were hardcoded for the dark themes; a dedicated light-theme override keeps the dark, Dracula, Nord and Ocean themes unchanged.
- **ComfyUI Workspace Folder Selector**: The folder dropdown in the thumbnail rail now gives its options an explicit background and text color, fixing folder names rendering as white-on-white in the native dropdown.


## [0.17.5] - 2026-07-13

### Added

- **Civitai Links**: Model and LoRA hashes in the Image Modal are now clickable and open the matching Civitai page. The lookup happens only when you click — a single request to Civitai's public API, with the result cached locally so each hash is only ever looked up once. Works with A1111, Forge, SD.Next and Fooocus images, plus ComfyUI images saved with the MetaHub Save Node. Can be fully disabled under Settings → Privacy. Indexing and browsing remain 100% offline, as always.

### Fixed

- **Generator Detection Priority**: Reordered metadata parser dispatch so DreamStudio, Draw Things, Midjourney, Niji and Forge images are correctly identified instead of being swallowed by the generic Automatic1111 catch-all.
- **MetaHub Save Node Tags/Notes**: Tags and notes from MetaHub Save Node images are no longer dropped during metadata normalization.
- **Large Library Metadata Re-reads**: Files that overflowed the batch read budget are now re-read consistently, and truncated WebP metadata is detected and re-read the same way PNG already was.
- **Folder Tree Sorting**: Subfolders now sort case-insensitively and naturally (matching Finder/Windows Explorer) instead of raw filesystem order.
- **macOS External File Drag**: Dragging grid cards onto ComfyUI or into Finder on macOS now transfers the actual file instead of a text clipping.

## [0.17.4] - 2026-07-11

### Improved

- **Create New Folder in Move/Copy**: Added a "Create New Folder" option to the Move/Copy To panel, with folder-tree navigation for picking or creating the destination.
- **ComfyUI Workspace Drag & Drop**: Added drag-and-drop for bringing images into the ComfyUI workspace.
- **ComfyUI Workflow Tools**: Simplified the Image Modal workflow experience around the embedded original workflow, combining parameters with the visual graph, adding a dedicated node list with editable parameters, and a metadata-only workflow option.
- **ComfyUI Workflow Preview**: Enlarged the visual workflow canvas with an expandable view, opaque node cards, collision-aware positioning, draggable node arrangement, and a clear Restore Layout action.
- **Filter Recovery**: Added a clearer empty state when filters return no images, with convenient Clear All actions beside active filters and in the results area.
- **Accessibility and UI Feedback**: Improved visible keyboard focus and tactile feedback across toolbar, search, modal, facet filter, rating, pagination, view, and queue controls, added copy-confirmation feedback in the Image Modal and Image Card, a keyboard shortcut hint in the search bar, and keyboard access for the ComfyUI metadata toggle.
- **Large Library Performance**: Reduced temporary allocations and repeated processing across analytics, prompt similarity, Smart Library clustering, the search/filter worker, image grouping and stacking, path filtering, and the image store.

### Fixed

- **Collections Grouping**: Fixed Group By inside open Collections so date, name, and generation-session grouping work in both grid and table views, including Jump To navigation.
- **ComfyUI Metadata Truncation**: Fixed metadata loss for large embedded ComfyUI workflows in PNG files by re-reading the full file when a head-read truncates metadata chunks.
- **Checkpoint Facets**: Fixed checkpoint facets so they stay scoped to the current library.
- **Folder Filters**: Fixed folder filters so they derive correctly from the selected directory prefix.
- **macOS Audio Playback**: Fixed macOS audio playback mitigation for embedded media.

## [0.17.3] - 2026-06-19

### Added

- **Creator Attribution**: Added Image MetaHub creator attribution support from embedded metadata, including persisted attribution tokens and attribution-aware Pro/license checkout links.
- **Delete Confirmation Option**: Added a Viewer setting to skip delete confirmations for faster cleanup workflows.

### Improved

- **MetaHub Save Node Metadata**: Improved parsing for MetaHub-generated PNG, JPEG, WebP, and video metadata, preserving attribution, analytics, Pro payloads, generation type, lineage, LoRAs, and recovered workflow details.
- **ComfyUI Workflow Parsing**: Improved extraction for subgraph-backed ComfyUI workflows, grouped Flux workflows, Ideogram 4 scheduler flows, rgthree/LoraManager LoRA nodes, text joiners, guiders, schedulers, switches, and muted-node handling.
- **Performance**: Reduced unnecessary intermediate array allocations across analytics, file indexing, library filtering, automation rules, similar-image search, and cache-heavy paths to improve responsiveness on large libraries.
- **Accessibility**: Improved keyboard and screen reader accessibility across comparison controls, changelog buttons, settings controls, and modal/navigation focus states.
- **Find Similar Matching**: Improved similar-image matching with normalized prompts, LoRA weight handling, checkpoint and folder scoping, better result scoring, and model/prompt overlap grouping.
- **Cache Delta Reliability**: Improved chunked cache delta writes with serialized updates, safer payload sanitization, fallback cache creation, and pruning by both image id and relative path.

### Fixed

- **Open Generated Image Deep Link**: The MetaHub Save Node deep link now adds the containing folder to the Directory List, indexes only the generated file, and opens it directly instead of scanning the entire output folder.
- **Watched Folder Removals**: Fixed watched-file removal handling so UI state, open modals, selection, comparison, and cache entries stay in sync after files are deleted.
- **Generation Queue Controls**: Fixed the Clear Finished button state so it is disabled and clearly explained when there are no finished items to clear.

## [0.17.2] - 2026-06-11

### Fixed

- **ComfyUI Workspace Reloads**: Fixed embedded ComfyUI reload behavior so failed or hidden views can reopen the configured ComfyUI URL correctly.
- **ComfyUI Workflow Loading**: Fixed stale workflow load requests that could be reused after already being handled.
- **Watched Folder Deletions**: Improved deletion handling for auto-watched folders so removed files are reconciled through the watcher instead of being removed twice.
- **Cache Delta Updates**: Improved cache delta writes after watched file removals and added safer retry handling when replacing cache chunks.

## [0.17.1] - 2026-06-11

### Added

- **Ideogram v4 Metadata Support**: Added ComfyUI parser support for Ideogram v4 / KJ prompt-builder workflows, including subgraph-prefixed nodes, prompt reconstruction, model/VAE, CFG, scheduler, sampler, steps, and seed extraction.
- **Desktop Deep Links**: Added `imagemetahub://` protocol handling so the desktop app can open folders from deep links, CLI directory arguments, and second-instance launches.
- **Rating Hotkeys**: Added 1–5 keyboard shortcuts for quickly applying ratings to the active image or current selection.

### Improved

- **Find Similar Workflow**: Improved Find Similar with a minimum prompt similarity slider, result-set filtering, scoped result navigation, and a smoother inspect-results flow.
- **Large Library Performance**: Reduced temporary array, map, and set allocations across collections, file sync, image editing, and large ComfyUI workflow rendering.
- **Accessibility**: Added clearer labels, titles, and decorative SVG handling across filter controls, the image editor, hotkey help, and browser compatibility surfaces.
- **Update Notifications**: Replaced the native update dialog with a cleaner in-app update modal that shows release notes, download progress, and clear install options. 

### Fixed

- **Find Similar Modal Layout**: Fixed footer visibility, sidebar scrolling, and long checkpoint/LoRA text overflow in Find Similar results.
- **What's New Modal**: Fixed a startup race that could cause the “What’s New” modal to reopen on every launch after the current version had already been viewed.
- **Version on UI**: Corrected versioning on Folder Selection screen.

## [0.17.0] - 2026-06-05

### Added

- **Expanded Compare View**: Added new two-image comparison modes, including slider, hover, flicker, difference map, loupe, and edge comparison.
- **Built-in Image Editor**: Added a new local image editor for still images, with adjustments, crop, rotate, flip, resize, sharpen, blur, annotations, text, highlights, blur/pixelate regions, undo/redo, zoom, Save As, and Overwrite.


### Improved

- **Image Editing Tools**: Expanded the previous adjustment panel into a fuller editing workflow with separate controls for adjustments, crop, transform, resize, and enhance tools.
- **Performance and Responsiveness**: Improved responsiveness in large libraries, faster image viewer navigation, and reduced UI slowdowns during cache updates, file watching, and rapid browsing.
- **Image Viewer Navigation**: Improved rapid left/right navigation in the image viewer, especially when holding arrow keys through large folders.
- **Image Viewer Zoom**: Improved fit/actual-size zoom behavior and zoom limits in the image viewer.
- **ComfyUI Metadata Parsing**: Improved metadata extraction from ComfyUI workflows, including better support for additional node patterns and workflow graph structures.
- **Edited Image Saving**: Improved Save As and Overwrite behavior for edited images so saved files are refreshed in the library more reliably.
- **Media Playback Diagnostics**: Improved audio/video playback diagnostics to help identify desktop media playback issues.
- **Accessibility**: Added more accessible labels and control descriptions across icon-only buttons and editor/viewer controls.

### Fixed

- **Watched File Deletions**: Fixed watched file deletions so removed files are cleared from library cache more reliably without blocking the app.
- **Image Viewer Performance**: Fixed slowdowns caused by heavy sidebar updates during fast image navigation.
- **Edited Image Metadata**: Fixed edited image saves so generated PNGs carry updated output size and edit information more consistently.
- **Video Metadata Parsing**: Improved validation for MetaHub video metadata so invalid fallback metadata is no longer treated as a prompt.
- **ComfyUI Seed Parsing**: Fixed explicit ComfyUI seed `0` values being treated as missing in some metadata parsing paths.

## [0.16.1] - [2026-05-23]

### Added

- **Image Library Grouping**: Added Library Group By separators for date, name, and inferred generation sessions, plus Jump To navigation with calendar badges for date/session groups and representative thumbnails.
- **ComfyUI Workflow Actions**: Added richer ComfyUI workflow entry points across the main app, image viewer, grid, and embedded workspace, including workflow action coverage and desktop IPC support for workspace preview behavior.
- **ComfyUI Workspace Metadata Copying**: Added copy actions for workspace metadata fields and clearer image dimension display in the ComfyUI Workspace context panel.
- **Media Playback Diagnostics**: Added audio/video playback event diagnostics and imh-media protocol logging to help investigate early Electron Helper crashes on macOS.

### Improved

- **Large Library Performance**: Reduced temporary allocations and queue overhead in large libraries by avoiding `Array.shift()` hot paths, removing intermediate arrays during `Set`/`Map` construction, and optimizing lookup map initialization across store, thumbnail, lineage, and automation flows.
- **ComfyUI Visual Workflow Performance**: Reworked visual workflow graph depth calculation to avoid recursive stack overflows on long workflows and reduced object iteration overhead for large ComfyUI graphs.
- **Edited PNG Metadata Preservation**: Improved edited PNG saves so ComfyUI workflow metadata is preserved when image adjustment exports write PNG bytes.
- **Workspace Bulk Action UX**: Added clearer disabled-state tooltips for ComfyUI Workspace bulk actions so users can tell what selection is required.
- **Accessibility**: Added missing accessible labels to icon-only controls across the ComfyUI Workspace, directory list, preview/sidebar, image viewer, automation rules, sidebar, and batch export surfaces.
- **Hotkey Reset Safety**: Added a confirmation dialog before resetting all custom hotkeys.
- **macOS Media Safe Mode**: Documented the opt-in `IMH_MEDIA_SAFE_MODE=1` launch mode for testing GPU-related media playback crashes without affecting normal launches.

### Fixed

- **Grid Selection Behavior**: Improved multi-selection anchoring for Cmd/Ctrl-click and Shift-click, ignored stale selection anchors, and added toolbar support for clearing grid selections.
- **Adjustment Discovery**: Made image adjustments easier to find from the image details panel.
- **Bulk Favorite Behavior**: Fixed mixed favorite selections so the toolbar applies a deterministic all-favorite or all-unfavorite state instead of toggling each item independently.
- **ComfyUI Queue Monitor Loop**: Fixed repeated ComfyUI status updates causing queue monitor update loops.
- **ComfyUI Visual Workflow Upstreams**: Fixed visual workflow handling for missing upstream nodes.
- **Bulk Delete Shortcut Handling**: Fixed duplicate confirmation dialogs and repeated delete attempts when deleting selected images with the Delete key.
- **ComfyUI Workspace Prompt Selection**: Fixed the workspace image preview metadata panel so selecting prompt text no longer collapses the expanded parameters box.
- **Jump To Group Preview State**: Fixed stale hover previews from reappearing when reopening the Jump To Group menu after selecting a group or closing the menu.

## [0.16.0] - 2026-05-12

### Added

- **Image Adjustment Editing**: Added an adjustment panel in the Image Modal for brightness, contrast, saturation, and hue, with desktop Save As and Overwrite workflows that export PNG output while preserving generation metadata.
- **Embedded ComfyUI Workspace**: Added a dedicated ComfyUI Workspace view with an embedded ComfyUI browser, image context panel, workflow metadata tabs, thumbnail navigation, copy/generate actions, and direct open actions from grid/table image contexts.
- **ComfyUI Queue Detection**: Added optional monitoring for ComfyUI jobs started outside Image MetaHub, showing waiting/processing/done/failed status, progress, output previews, and cancel support in the generation queue.

### Improved

- **Large Library Memory Usage**: Reduced OOM risk in large ComfyUI libraries by compacting oversized raw metadata, streaming cache diffing across chunks, using lighter Electron file handles, increasing renderer heap headroom, and avoiding automatic table thumbnails in very large result sets.
- **Large Library Cache Reconciliation**: Improved startup and manual cache checks for large folders by applying lightweight UI deltas and persisting chunked cache updates without rehydrating the entire library.
- **Cache Controls**: Clarified cache reset actions and added library cache clearing support from settings.
- **Trial Migration**: Reset eligible non-Pro trial state for this release so users affected by earlier trial behavior can start fresh.
- **Accessibility**: Added accessible labels to search, compare zoom controls, reset zoom, and generate variation icon-only controls.

### Fixed

- **macOS Keyboard Navigation**: Fixed Page Up/Page Down navigation in the image grid and kept folder tree keyboard navigation scrolled to the focused folder.
- **What's New Persistence**: Fixed the changelog splash screen reopening on every launch after the current version had already been viewed.
- **Video Viewer Scaling**: Fixed video sizing in the Image Modal so portrait and landscape videos fit the available viewer area without cropping playback controls.
- **Smart Library Cluster Persistence**: Fixed Smart Library cluster restore so cached stacks persist across sessions.
- **Cache Version Reindexing**: Fixed stale parser-version cache summaries so app updates reparse invalid cached metadata instead of leaving outdated metadata or empty cached libraries.
- **Scoped Folder Refresh Cache Persistence**: Fixed scoped folder refreshes so cache updates preserve unrelated cached entries while correctly applying changed and deleted files.
- **Desktop Saved Image Indexing**: Fixed desktop file handling paths used when saved or overwritten images are indexed/reparsed, including more accurate file type handling for edited outputs.

## [0.15.4] - 2026-05-02

### Added

- **Advanced Folder Management**: Added directory tree view with subfolder navigation, drag-and-drop file transfers, directory renaming, and global hotkey support for clipboard operations.
- **Generated Output Preview**: Added a dedicated preview modal for completed generation queue results.

### Improved

- **Generation Queue**: Rebuilt queue execution and progress tracking for clearer A1111/ComfyUI status, FIFO scheduling, clickable results, thumbnails, and lower-memory previews.
- **Image Grid Navigation**: Improved keyboard navigation, focused image state, page-boundary handling, preview updates, and thumbnail warmup behavior.
- **ComfyUI Workflow Experience**: Improved workflow JSON resolution, dimension target detection, error display, workspace tab persistence, and image modal integration.
- **Slideshow Experience**: Improved slideshow exit behavior and covered it with focused tests.
- **Accessibility**: Added accessible labels to modal close buttons.

### Fixed

- **Maximum Update Depth Error**: Fixed a critical "Maximum update depth exceeded" error during heavy indexing. Stabilized array references in the application state to prevent infinite re-rendering loops when new batches of images are loaded.
- **Generation Queue Cancellation**: Fixed canceled A1111 and ComfyUI jobs blocking the queue, leaving stale artifacts, or clearing progress for the next job.
- **Folder Rename State**: Fixed directory rename edge cases including nested root remapping, folder filter preservation, and stale rename state.
- **Clipboard Paste Recovery**: Fixed failed folder paste operations so the clipboard contents are retained.
- **Image Grid Layout**: Fixed column count and transition issues that could make thumbnail navigation feel inconsistent.

## [0.15.3] - 2026-04-25

### Fixed

- **React Hook Ordering in Preview/Viewer Navigation**: Fixed a React hooks violation in `ImagePreviewSidebar` that could turn the app black when changing the active preview image, opening thumbnails, or navigating the image viewer.
- **Arrow Key Event Propagation**: Enhanced arrow key navigation in `ImageModal` by preventing event propagation, resolving conflicts with other keyboard handlers that could interrupt navigation flow.

## [0.15.2] - 2026-04-24

### Improved

- **Thumbnail Loading Performance**: Refactored the desktop thumbnail pipeline so cached image thumbnails resolve through URL-backed disk cache hits instead of per-image binary IPC, Blob creation, and Object URL churn.
- **Thumbnail Cache Scheduling**: Added batched thumbnail cache resolution, manifest-backed cache lookup, visible-first scheduling, and main-process thumbnail generation for faster grid loading and better responsiveness in large folders.

### Fixed

- **Video Thumbnails in Grid**: Fixed video thumbnails being generated or resolved but not displayed in the grid, leaving videos stuck on placeholder tiles.
- **v0.15.1 Hotfix Follow-up**: Restored normal thumbnail loading behavior while keeping the media memory-safety protections that prevent large video/audio files from being read fully into renderer memory.

## [0.15.1] - 2026-04-23

### Fixed

- **Desktop Media Memory Safety**: Fixed a v0.15.0 regression where large video or audio files could be read fully into renderer memory when the desktop streaming media URL path failed, potentially causing black screens or renderer crashes on macOS.
- **Video Thumbnail Guardrails**: Reduced thumbnail generation concurrency, capped active thumbnail object URLs, reused legacy thumbnail cache entries where possible, and skipped renderer-side video thumbnail generation for videos with unknown size or over 80 MB to avoid memory spikes during cache refresh.

## [0.15.0] - 2026-04-23

### Added

- **Automation Rules**: Added persistent rules that can automatically tag images and add them to collections based on searchable conditions, metadata facets, ratings, favorites, telemetry, prompts, filenames, dimensions, generators, and other library filters. Includes live previews, manual apply, duplication, enable/disable controls, and optional execution for newly indexed images.
- **Find Similar + Compare Flow**: Added a new `Find similar...` workflow in the grid, table, Image Modal, and Model View for finding prompt matches and related images across checkpoints, then sending the results directly into Compare Mode.
- **Slideshow Mode**: Added fullscreen slideshow playback for the current selection or active browse scope, with keyboard controls plus configurable interval and filename overlay settings.
- **Audio Library Support**: Added indexing, metadata extraction, filtering, library views, and in-app playback for common audio formats including MP3, WAV, FLAC, OGG/OGA, M4A, AAC, OPUS, AIFF/AIF, and WMA.
- **Editable Metadata Workflow**: Added a metadata editor for normalized generation fields in the viewer, including prompt, negative prompt, model, resources/LoRAs, seed, steps, CFG, sampler, scheduler, dimensions, and notes, while keeping edits local and reversible through shadow metadata.

### Improved

- **Compare Mode Clarity**: Compare Mode now highlights the matching metadata panel based on hover position and opens with metadata collapsed by default for faster visual review.
- **Transparency-Aware Previews**: Grid thumbnails, table previews, sidebar previews, footer previews, and the Image Modal now preserve alpha channels consistently and display transparent images over a checkerboard background.
- **Windowed Viewer UX**: Floating image windows are more reliable around focus, activation, dragging, offscreen recovery, footer layering, sidebar resizing, and optional minimize/restore motion.
- **Selection and Navigation Scope**: Opening images from the grid, table, stacks, collections, or background-open actions now preserves multi-selection and keeps navigation tied to the active scope.
- **Tagging and Filtering Workflow**: Added clear buttons to facet searches, kept mixed-selection tags available in batch tagging, and allowed clicking existing batch-tag chips to apply that tag to the full selection.
- **Image Rename Workflows**: Added inline rename in the grid plus rename actions in grid/table context menus and the Image Modal, while preserving subfolders and original extensions.
- **Indexed Subfolder Transfers**: Bulk copy/move actions can now target indexed subfolders, including nested folders and symlinked or aliased destinations.
- **Unified Export Metadata Policies**: Added a shared export flow for single-image and batch export with metadata policies to preserve original metadata, strip metadata entirely, or save a standardized `Image MetaHub + A1111` compatible PNG copy.
- **Large Library Responsiveness**: Improved Smart Library clustering behavior and added optional performance diagnostics for troubleshooting search, grid, thumbnail, and viewer responsiveness.
- **Viewer Metadata Actions**: Image Modal and Image Preview Sidebar now share clearer entry points for editing metadata, exporting edited copies, exporting without metadata, and switching between original and edited metadata views.
- **Export Pipeline Consistency**: Unified desktop export handling behind a single request model so regular export, batch export, metadata stripping, and metadata rewrite all follow the same scope-aware workflow.

### Fixed

- **Library Watcher Refresh**: Moved or deleted files, removed watched folders, sidecar metadata updates, and refreshed audio/video files now sync more reliably without stale or duplicated entries.
- **Rename State Consistency**: Renamed images now keep selections, previews, detached modal references, annotations, collections, Smart Library clusters, and cached thumbnail state aligned to the new ID and path.
- **ComfyUI Wildcard Prompt Parsing**: Fixed `ImpactWildcardProcessor` handling so linked `populated_text` / `wildcard_text` inputs resolve correctly instead of being treated as literal prompt text.

## [0.14.1] - 2026-04-10

### Added

- **Collections**: Added a dedicated `Collections` tab for reusable image groups, with manual and tag-driven collections, multi-tag rules, ordering, cover images, collection cards, in-place settings, and collection actions across the grid, table, Image Modal, and toolbar, including saving or adding the current filtered result set.

### Improved

- **Unified Tag Entry UX**: Manual tag entry in `ImageModal`, `ImagePreviewSidebar`, and `Tag Manager` now shares the same suggestion combobox, keyboard navigation, mouse selection behavior, and match ranking, making tag suggestions feel consistent everywhere.
- **Tagging Controls in Settings**: Added viewer settings for tag suggestion count and visible recent-tag chips, while keeping a larger internal recent-tag history so quick picks stay useful without overwhelming the UI.
- **Safer Bulk Tag Suggestions**: The Tag Manager's comma-separated input now applies autocomplete only to the active CSV token, making multi-tag edits faster and less error-prone.
- **Viewer Annotation Layout**: Moved the star rating control above the tag editor in the full image view and preview sidebar so tags have more horizontal space.
- **Header and Navigation Polish**: Refreshed the header layout, aligned view navigation more cleanly, added Collections to the main view switcher, and reduced overlay issues around Settings and other top-level controls.
- **Stable Sidebar Layout**: Restored the single-scroll sidebar filter flow and tightened sidebar sizing so folder, tag, and filter browsing remains predictable.

### Fixed

- **License Persistence on Restart**: Fixed an Electron settings persistence regression where saving general app settings could overwrite the stored license block, causing Pro users to fall back to Free Mode after restart.
- **Live Collection Removal**: Fixed removing images from auto-updating tag collections so removed images stay excluded unless explicitly added back.
- **Collection Settings Conversion**: Fixed clearing Auto-Add Tags in Collection Settings so tag-rule collections keep their currently resolved images when converted to manual collections.
- **Frozen Collection Membership**: Fixed disabling auto-update on tag-driven collections so the frozen snapshot preserves the resolved, curated membership instead of reintroducing previously removed tag matches.
- **Manual Collection Counts**: Fixed manual collection membership and counts so deleted or unindexed images no longer remain in resolved collection results.
- **Collection Sort Ordering**: Fixed new collection ordering after deleted collections so sort indexes are allocated from the current maximum instead of reusing stale positions.
- **Filtered Collection Reordering**: Fixed collection move buttons while searching collections so they reflect the collection's global order instead of the filtered list position.
- **Tag Input Enter Behavior**: Fixed tag combobox Enter handling so typed tags submit as entered unless the user explicitly navigates to a suggestion first.
- **Search Field Hotkeys**: Fixed global hotkeys firing while typing in text inputs, preventing search text from being interrupted by app actions.
- **Preview Sidebar Opening Unexpectedly**: Fixed the Image Preview sidebar opening by itself after search/filter changes or view switches by limiting automatic preview restoration to active grid keyboard navigation.

## [0.14.0] - 2026-04-06

### Added

- **Visual ComfyUI Workflow Inspector**: Added a visual node-based editor inside the ComfyUI generation modal and Image Details Modal, with zoom/pan controls, editable node fields, embedded-layout support, and an advanced JSON fallback for debugging edge cases.
- **ComfyUI Node View**: Added a dedicated `Node View` alongside Library, Smart Library, and Model View, with searchable exact node-type catalogs, per-node result counts, and multi-select OR filtering for images that contain embedded ComfyUI workflows.
- **Image Lineage for Transformations**: Added explicit lineage support for `img2img`, `inpaint`, and `outpaint`, so transformed images are no longer treated as generic generations. The viewer now shows the generation type, source/input image status, denoise strength when available, and direct navigation between source and result when the original image can be recovered with confidence.
- **Analytics Explorer**: Rebuilt analytics into an interactive explorer with `Overview`, `Resources`, `Time`, `Performance`, and `Curation` views, scope switching between the current results and full library, cohort comparison tools, and one-click promotion of analytics insights into live filters.
- **Windowed Image Viewer**: Added support for multiple open image windows with drag, resize, minimize/maximize, and dockable or collapsible details so images can be compared and inspected more flexibly.
- **Image Ratings**: Added persistent 1-5 ratings for images, including star controls in the viewer, badges in the library views, bulk rating actions, and multi-select rating filters in the sidebar and advanced filters.
- **Startup Verification Modes**: Added configurable startup verification modes for saved folders, so the app can now open from cache only, reconcile in the background, or verify folders strictly before startup completes.
- **Manual Tag Management**: Added a persistent manual tag catalog so empty tags remain visible in the sidebar, plus right-click tag actions for renaming, clearing tags from images, removing unused tags, and clearing/deleting used tags in one step.
- **Metadata Type Filters**: Added checkbox filters for `txt2img` / `img2img` generation modes and `Images` / `Videos` file types in `Metadata & File Filters`.
- **Manual Metadata Recovery**: Added `Reparse Metadata` actions for single images and multi-selection workflows, reprocessing only the chosen files and updating their cached metadata without requiring a full folder refresh or cache clear.
- **Expanded Compare View**: Added support for comparing up to 4 images at once, with new `Side Strip` and `2x2 Grid` layouts for 3-4 image sets, plus improved Compare integration with the windowed viewer workflow.

### Improved

- **Electron Privileged IPC Hardening**: Restricted renderer-driven write operations to app-internal paths or user-approved export destinations, tightened generator launch requests so they must match the saved integration settings, and limited test-only update dialog exposure to development builds.
- **Offline License Integrity**: Revalidated persisted Pro/Lifetime state on startup, removed the temporary "unlock during initialization" window for paid features, and limited the `IMH_DEV_LICENSE` shortcut to development builds only.
- **Background Worker Guardrails**: Added validation and sane limits for clustering and auto-tagging worker payloads so malformed or extreme jobs fail fast instead of consuming excessive CPU or memory.
- **ComfyUI Variation Controls**: Expanded the ComfyUI generation modal with workflow mode selection, model-family aware resource overrides, LoRA controls, source image policy for transform workflows, and better handling for original-graph assets.
- **Favorites Icon Refresh**: Updated favorite actions and indicators to use a heart icon instead of a star for clearer separation from the new rating system.
- **Sidebar Faceted Filters**: Reworked the sidebar filter experience around dedicated facet sections for checkpoints, LoRAs, samplers, and schedulers, with per-value include/exclude actions, result counts, in-section search, and clearer active-filter chips.
- **Tag Match Mode**: Added an `Any / All` toggle for included manual tag filters in the sidebar, allowing tag searches to match any selected tag or require all selected tags for narrower curation workflows.
- **Large Library Responsiveness**: Significantly improved responsiveness for large libraries by moving lineage resolution out of the image modal hot path, reducing expensive modal navigation lookups, and cutting renderer churn during indexing and filtering.
- **Cached Startup Stability**: Reduced reopen instability on large libraries and made startup verification less intrusive by default, improving launches from cache on heavy libraries.
- **Sidebar Visual Cohesion**: Simplified the sidebar styling into a more consistent, subdued visual system and made the `Generation Parameters` section collapsible like the other filter groups.
- **Resizable Side Panels**: The left filter sidebar, Image Preview sidebar, generation queue, and Image Details Modal sidebar can now be resized by dragging their edges, with widths preserved between sessions for a more adaptable workspace.
- **Generation Queue Compatibility**: Updated the existing generation queue to persist and retry the new workflow-native ComfyUI parameters, including workflow mode, source image policy, advanced JSON overrides, and mask inputs.
- **Cross-Generator Transformation Detection**: Improved metadata parsing for ComfyUI, Automatic1111, Forge, SD.Next, InvokeAI, and Draw Things to detect transformation workflows more reliably, preserve lineage references during indexing, and surface img2img-specific parameters in a normalized way.
- **Generator Faceting**: Added sampler-aware caching and filtering support so sampler and scheduler metadata can be browsed more accurately from the sidebar and advanced filters.
- **Analytics Cohorts & Coverage**: Analytics summaries now account for favorites, ratings, GPU devices, telemetry presence, and bucketed performance ranges more accurately, making curation and performance comparisons more useful on mixed libraries.
- **Task-Based Settings Navigation**: Reorganized the Settings modal into focused Library, Viewer, Integrations, Appearance, Privacy, and Shortcuts panels with sidebar navigation and compatibility for legacy deep links.
- **Lineage Fallback Clarity**: When a transformation is detected but the original image cannot be recovered with confidence, the UI now states that clearly instead of implying a weak or uncertain match.
- **Grid Filename Readability**: Thumbnail captions now support a two-line layout, making long filenames and full-path display more usable without requiring fullscreen zoom.
- **Copy Submenu in Grid Context Menu**: Grouped copy actions under a `Copy` submenu in the image grid, including prompt, negative prompt, seed, and checkpoint.
- **Cross-Platform Path Handling**: Replaced hardcoded Windows path joins in Electron viewer utilities with platform-aware path resolution to keep desktop-only actions working more reliably on macOS and Linux.

### Fixed

- **ComfyUI Payload Parsing Safety**: Added size limits around base64 decode, regex fallback scanning, and zlib inflate paths to avoid oversized metadata payloads causing memory or responsiveness spikes during parsing and indexing.
- **Watcher Lifecycle IPC**: File watcher notifications now guard against destroyed renderer windows before sending events, avoiding shutdown-time errors and stray IPC churn.
- **Deduplication Helper Feedback**: Applying or clearing deduplication suggestions now surfaces visible success/error feedback instead of failing silently in the UI.
- **Electron Window Restore**: The desktop window now reopens on the last monitor with the previous size and position when that display is still available, while safely falling back to a visible screen when monitor layouts change.
- **Startup Folder Reconciliation**: Cached folders are now silently reconciled against disk on launch, so files created while the app was closed are indexed automatically instead of requiring a manual folder refresh.
- **Open-Ended Advanced Ranges**: Step and CFG filters now preserve min-only or max-only searches instead of dropping partially filled ranges.
- **Facet Value Normalization**: Models, LoRAs, samplers, schedulers, and related indexed facet values are now sanitized more aggressively during hydration and filtering, preventing malformed metadata from breaking counts, chips, or filter matches.

## [0.13.2] - 2026-03-23

### Added

- **Indexed Folder Transfers**: Added desktop support for copying or moving images between indexed folders, including a destination picker modal, concurrent transfer handling, and preservation of tags, favorites, and shadow metadata.
- **Editable Field Context Menu**: Added a native right-click context menu with `Cut`, `Copy`, and `Paste` for editable text fields such as the search bar.
- **Metadata Selection Context Menu**: Added right-click actions for selected text in `ImageModal` and `ImagePreviewSidebar`, including `Copy` and `Search Selection` for faster filtering from prompts and metadata.
- **Viewer Annotation Hotkeys**: Added customizable image-viewer shortcuts for toggling favorites, focusing the add-tag field, and deleting the current image without leaving keyboard navigation.

### Improved

- **Large Library Browsing Performance**: Significantly improved browsing responsiveness for large libraries by separating thumbnail state from the main image collections, reducing unnecessary full-list updates as thumbnails arrive.
- **Thumbnail Loading Pipeline**: Reworked thumbnail scheduling so visible items are prioritized, background warmup is throttled, and the first visible images fill in faster during startup, folder changes, and infinite scrolling.
- **Directory Load Feedback**: Added a "Loading Library" progress bar with per-folder progress directly in the directory list, including a scanning state while totals are still being determined.
- **Directory Discovery Speed**: Greatly reduced the delay before indexing starts on large folders by parallelizing Electron-side file stat collection during directory scanning.
- **Viewer Responsiveness**: Improved Image Modal loading behavior so the full-resolution image is prioritized over background thumbnail warmup, reducing the delay after the thumbnail preview appears.
- **Viewer Generate Actions**: Added per-provider viewer toggles in Settings so Automatic1111 and ComfyUI actions can be hidden independently in Image Modal and Image Preview Sidebar, with single-provider labels simplified to `Generate`.
- **ComfyUI Metadata Compatibility**: Improved parsing for prompt-only ComfyUI graph payloads, added support for `smZ CLIPTextEncode`, and normalized prompt whitespace for cleaner imported prompts.

### Fixed

- **Search Filter**: Fixed a bug where pressing the ESC key to close the image modal would also inadvertently clear the active search filter text.
- **Settings**: Fixed a critical bug where `settings.json` could become corrupted on exit, causing user preferences (like disabling auto-updates) to reset to defaults on the next launch. Implemented atomic file saves to guarantee settings integrity.
- **Auto-Updater**: Fixed an issue where background update checks would display an intrusive error dialog if the internet was disconnected or blocked by a firewall. Also prevented cached update dialogs from appearing when the auto-update setting is disabled.
- **Draw Things**: Fixed missing LoRA weights and parsing issues for recent Draw Things metadata formats.
- **Metadata Display**: Fixed inconsistent CFG scale display for some parsed images by normalizing both `cfgScale` and `cfg_scale` metadata field variants.
- **Library Grid**: Fixed filename labels being overlapped by thumbnails below them when "Show filenames under thumbnails" was enabled.
- **Display Settings**: Fixed "Show full file path" so it now displays the actual full image path in both grid and list views, with safer truncation for long paths in the grid.
- **Thumbnail Generation During Indexing**: Fixed a regression where thumbnail generation could be blocked while a directory was still indexing, causing empty-looking grids and delayed thumbnail appearance exactly when loading a folder.
- **Folder Load Empty State**: Fixed cases where newly added or cached folders could briefly show "No images found" even though discovery or cache hydration was still in progress.
- **Electron Fallback Image Paths**: Fixed Electron image loading fallbacks for files inside subfolders so modal/sidebar/comparison views resolve the correct relative path and avoid unnecessary load failures or delays.
- **Image Source Refresh**: Fixed thumbnail/full-image refresh behavior for files that change content while keeping the same image id, reducing stale visual state after updates.

## [0.13.1] - 2026-03-16

### Added

- Bulk tagging support in the Tag Manager (comma-separated tags)
- Multi-image selection in the image grid
- "Go to folder" link after batch export success
- Support for additional ComfyUI nodes in metadata parsing:
  - `WanImageToVideo`
  - `KSamplarAdvanced`
  - `VHS_VideoCombine`
- Keep excluded folders visible in the directory tree (with a dimmed, strike-through styling) rather than hiding them entirely.
- Allow users to re-include previously excluded folders directly from the directory tree sidebar.

### Improved

- Native clipboard support for copying images/files
- Export folder handling outside indexed directories
- Internal ComfyUI parser type organization

### Fixed

- Selection state and alignment issues in the virtualized image grid
- Deselection / click handling issues during multi-selection
- Tag manager event conflict around tag removal confirmation
- Ensure images from excluded subfolders are correctly filtered out from the grid view by normalizing path separators (`/` vs `\`).
- Resolve cache directory based on user settings to ensure the correct path is used.

## [0.13.0] - 2026-02-03

### Added

- **Video & GIF Support**: Early implementation of support for video formats (MP4, WEBM) and GIFs, allowing indexing, thumbnail display, and playback within the viewer.
- **Image Stacking Navigation**: Fully implemented stack navigation, allowing users to stack images with the same prompt, drill down into stacks, and navigate back to the main view seamlessly.
- **Subfolder Removal**: Added ability to exclude specific subfolders from the index directly from the directory tree context menu.
- **Partial Folder Refresh**: New efficient refresh mechanism for subfolders that updates only the specific directory cache without re-indexing the entire library.
- **Random Sort**: New "Random" sort order with a "Reshuffle" option.
- **UI & UX Improvements**:
  - Added "Copy Raw Metadata" to context menus.
  - Removed expansion arrows from empty folders to improve navigation clarity.

### Improved

- **Indexing Performance**: Major underlying optimization to file indexing (Phase B), significantly reducing time and UI lag for large libraries. Switched to synchronous header reads with controlled concurrency, eliminating disk contention and improving read times by ~98% (from ~800ms to ~10ms).

### Fixed

- **Thumbnail Staling**: Resolved issue where thumbnails stuck to old versions after overwriting files.
- **Prompt Library**: Fixed crashes/instability in the Prompt Library (IndexedDB errors).
- **Cache Management**: Refactored cache manager code to adhere to best practices.
- **Indexing Resiliency**: Fixed an issue where interrupted indexing operations left files with incomplete metadata (stubs) in the cache that never got re-indexed. The system now automatically detects these incomplete entries on startup/refresh and forces them to be fully enriched, eliminating the need to clear cache after an interrupted scan.

## [0.12.2] - 2026-01-24

### Improved

- **Indexing Performance**: Faster Phase B indexing with head-only reads, deferred cache flushes, and batched UI merges/filter refresh to reduce stalls.
- **Image Loading Speed**: Modal and preview images now load faster via thumbnail placeholders and Blob URLs instead of base64.
- **ComfyUI LoRA Selection**: Added a searchable field for LoRAs in the "Generate with ComfyUI" modal.
- **Recent Tag Suggestions**: Newly added tags now show in suggestions and the list remains available when adding multiple tags.
- **External Drag & Drop**: Enabled dragging images from ImageModal to other programs.

### Added

- **Batch Export**: Export selected or filtered images in bulk to a folder or ZIP with progress tracking (desktop only).
- **Privacy Settings Tab**: New Privacy tab with content filtering controls for sensitive tags and blur behavior.

## [0.12.1] - 2025-01-13

### Fixed

- **V8 Cache Serializer Chunking**: Implemented size-based chunking to prevent oversized cache writes.

### Added

- **Grid Toolbar Selection Actions**: Added GridToolbar with selection actions for faster multi-image workflows.
- **Settings Modal Double-Click Toggle**: Added double-click toggle behavior for the settings modal.

## [0.12.0] - 2025-01-12

### Added

- **Smart Library Foundation - Image Clustering**: Revolutionary clustering system that organizes images into prompt-similarity stacks:
  - Background clustering worker with TF-IDF vectorization and hierarchical clustering
  - Multiple similarity metrics: Jaccard (token-based), Levenshtein (character-based), and hybrid scoring
  - Prompt normalization and FNV-1a hashing for efficient deduplication
  - Stack cards showing cover image, prompt preview, and image counts
  - StackExpandedView for browsing images within each cluster
  - Real-time progress streaming across clustering phases
  - File watcher integration: deletions automatically update clusters and remove empty ones

- **TF-IDF Auto-Tagging Engine**: Intelligent automatic tag generation from image metadata:
  - Metadata-weighted boosts for model and LoRA names for more relevant tags
  - ComfyUI workflow facts resolver for enhanced metadata extraction
  - Displayed in ImageModal and ImagePreviewSidebar
  - Auto-tag filtering with frequency counts
  - "Promote to tag" workflow to convert auto-tags into permanent tags
  - Per-tag removal capability

- **Enhanced Generation Workflow**: Comprehensive improvements to image generation modals and accessibility:
  - Generate dropdown in header for quick access to A1111 and ComfyUI generation from anywhere
  - Support for generation from scratch without requiring a base image
  - "Generate" option added to gallery context menu
  - Parameter persistence across sessions: model, LoRAs, cfg_scale, steps, randomSeed, and sampler/scheduler
  - "Load from Image" button to restore original image parameters after adjusting persisted values
  - Separated Sampler and Scheduler into distinct fields in ComfyUI modal (matching ComfyUI interface)

- **Smart Library UI**: Complete browsing interface for clustered images:
  - SmartLibrary.tsx with grid layout for stack cards
  - StackCard.tsx showing cover, prompt, and counts
  - Collections sidebar with filtering capabilities
  - Loading and empty states for better UX
  - Aligned with Gallery view for consistent experience
  - Reuses ImageGrid component for efficiency

- **Intelligent Deduplication Helper (Beta)**: Foundation for managing duplicate images:
  - Heuristic ranking: favorites -> file size -> creation date
  - Visual badges in ImageGrid for "best" vs "archived" images
  - Manual selection override support
  - Disk space savings estimation
  - Persistent deduplication preferences

### Changed

- **Directory Navigation**
- Refactored root folder behavior to align with standard Explorer patterns. Clicking a root folder row now selects and filters its content directly instead of opening the system file explorer.
- "Auto-watch" and recursive subfolder scanning are now enabled by default. New folders automatically index and watch all nested subdirectories.

### Improved

- **Performance Optimizations**:
  - Lazy thumbnail loading with IntersectionObserver for faster stack rendering
  - Increased thumbnail concurrency in thumbnailManager
  - Precomputed token/Jaccard filter to skip expensive Levenshtein comparisons
  - Efficient background worker architecture for non-blocking operations

- **Enhanced IPC & Cache Management**:
  - Exposed userData and FS helpers via IPC for cache operations
  - Stream progress updates across all clustering phases
  - Multiple cache path fallbacks for increased reliability
  - IndexedDB version bump to resolve mismatch issues
  - Guarded cache IPC writes against oversized metadata payloads to prevent scan crashes

### Technical Improvements

- **ComfyUI Integration**: Extended comfyUIParser.ts with workflow facts resolver for better metadata extraction

## [0.11.1] - 2025-01-10

### Added

- **External Drag & Drop**: Enabled native drag and drop support for images in the Gallery View. Users can now directly drag images from the application to external programs (ComfyUI, Photoshop, Discord, file explorer, etc.) for a seamless workflow.

### Fixed

- **Forge Metadata Parsing**: Fixed "No normalized metadata available" issue for images created with newer Forge versions (f2.0.1+). The Forge backend update removed "Forge"/"Gradio" keywords from metadata, causing images to fall through to A1111 parser. Updated detection logic to recognize Forge version patterns (`/Version:\s*f\d+\./i`) in addition to keyword matching. (Issue #108)
- **Image Compare Mode - Hover & Slider**: Fixed critical rendering bug where images appeared as black screen in Hover and Slider comparison modes. The issue was caused by `react-zoom-pan-pinch` wrapper not receiving explicit height styles, causing the container to collapse to 0px height. Added `wrapperStyle` and `contentStyle` inline styles to force proper dimensions.

### Improved

- **Auto-Watch Instant Sync**: Activating auto-watch now triggers an immediate folder refresh, ensuring the gallery is instantly synchronized with the current directory state without waiting for the next file change event.
- **Image Compare Mode - Slider Interaction**: Significantly improved slider usability:
  - Expanded clickable area from 1px to 40px (20px on each side of the divider line) for much easier dragging
  - Removed 180ms transition delay during drag operations for instant response
  - Smooth transitions still apply when using keyboard or range input for fine adjustments

## [0.11.0] - 2025-01-07

### Added

- **MetaHub Save Node for ComfyUI**: Official companion custom node released alongside this version:
  - Custom node that auto-extracts all generation parameters from ComfyUI workflows
  - Saves metadata in both A1111 and Image MetaHub formats for maximum compatibility
  - Includes MetaHub Timer Node for accurate performance tracking
  - Available on [ComfyUI Registry](https://registry.comfy.org/publishers/image-metahub/nodes/imagemetahub-comfyui-save) and [GitHub](https://github.com/LuqP2/ImageMetaHub-ComfyUI-Save)
  - Enables instant parsing (10-20x faster) and future-proof ComfyUI support without nodeRegistry maintenance
- **Auto-Watch Functionality**: Automatic folder monitoring for real-time image detection:
  - Individual toggle per directory with eye icon in directory list
  - Real-time file monitoring using chokidar for instant detection
  - Intelligent debouncing (500ms) and batch processing for optimal performance
  - Silent background processing without notifications or interruptions
  - State persistence - watchers automatically restored on app restart
  - Support for PNG, JPG, JPEG, and WEBP formats
  - Filters cache folders and system directories automatically
  - Perfect for monitoring ComfyUI/A1111 output folders during generation
  - **ComfyUI Generation Integration**: Complete workflow-based image generation directly from Image MetaHub:
    - "Generate with ComfyUI" button in ImageModal for creating variations
    - Full parameter customization (model, LoRAs, seed, steps, CFG, size)
    - Real-time WebSocket-based progress tracking during generation
    - Copy workflow JSON to clipboard functionality
    - Automatic integration with MetaHub Save Node for metadata preservation
    - Purple-themed UI distinct from A1111 integration
    - Connection testing and settings persistence
  - **Unified Generation Queue**: New queue sidebar for tracking A1111 and ComfyUI jobs:
    - Toggle queue from footer with badge count
    - Per-item progress with steps/images and overall progress bar
    - Actions for cancel, retry, remove, clear finished, and clear all
  - **Enhanced A1111 Generation**: Major improvements to Automatic1111 integration:
    - Model and LoRA selection with search filters in generation modal
    - Image size controls (width/height inputs)
    - "Remember last selected model" - automatically selects previously used model
    - Renamed "Generate Variation" to "Generate with A1111" for clarity
- **WebP Image Support**: Full support for WebP format across the application:
  - WebP indexing, parsing, and preview generation
  - MetaHub Save Node metadata detection in WebP files
  - Extends compatibility beyond PNG and JPEG
- **MetaHub Save Node Extended Support**: Enhanced integration with ComfyUI MetaHub Save Node:
  - **Automatic Tags Import**: Tags from `imh_pro.user_tags` are automatically imported into ImageAnnotations system for filtering
  - **Notes Display**: Notes from `imh_pro.notes` shown as read-only metadata in ImageModal and sidebar
  - **Performance Metrics**: GPU/performance analytics display with three-tier metric system:
    - Tier 1: VRAM peak usage, GPU device, generation time
    - Tier 2: Steps/second, ComfyUI version
    - Tier 3: PyTorch and Python versions
  - **Verified Telemetry Badges**: Visual badges and filter for images with verified analytics data
  - **Timer Node Support**: Integration with MetaHub Timer Node for accurate performance tracking
  - Support for both `analytics` and `_analytics` field naming conventions
- **Performance Analytics Dashboard**: New analytics visualizations for images with MetaHub Save Node telemetry data:
  - **Overview Cards**: Average speed (it/s), VRAM usage (GB), generation time, and telemetry coverage percentage
  - **Generation Time Distribution**: Histogram showing distribution of generation times across time buckets (< 1s, 1-5s, 5-10s, etc.)
  - **Performance by GPU Device**: Dual-axis bar chart comparing average speed and VRAM usage across different GPU devices
  - **Performance Over Time**: Timeline chart tracking generation speed and VRAM trends over days/weeks/months
  - **Dismissible Promo Banner**: Top banner with links to MetaHub Save Node (ComfyUI Registry and GitHub) for users without telemetry data
  - **Subtle Footer Reminder**: Always-visible footer link encouraging adoption of MetaHub Save Node
  - **localStorage Persistence**: Banner dismissal preference saved to avoid repeated prompts
- **Standalone Metadata Engine Package**: Extracted `@image-metahub/metadata-engine` v1.0.0-beta.1 as publishable npm package:
  - Parse metadata from 15+ AI generators (ComfyUI, InvokeAI, A1111, DALL-E, Adobe Firefly, Midjourney, etc.)
  - Dual build: CommonJS + ESM with TypeScript declarations
  - Normalized BaseMetadata schema for all formats
  - SHA-256 hashing and dimension extraction
  - Apache-2.0 license, ready for ecosystem adoption
  - Package size: 65.6 KB compressed, 353.1 KB unpacked
- **CLI Enhancements**: Improved command-line interface capabilities:
  - `--concurrency <n>` flag for parallel processing (defaults to CPU cores)
  - `--quiet` flag to suppress informational logs during bulk operations
  - Schema versioning (`schema_version: "1.0.0"`) in output
  - Standardized telemetry blocks in metadata output
  - JSONL indexing support
- **VAE and Denoise Display**: Added visual display of VAE model and denoise strength in metadata panels
- **Metadata Comparison Diff View**: Enhanced comparison modal with intelligent difference highlighting for iterating through generation variations:
  - **Toggle between Standard and Diff views**: New view mode button in comparison metadata panel
  - **Word-level diff for prompts**: Only changed words are highlighted (e.g., "brick" vs "wooden" or "yellow" vs "red")
  - **Smart field comparison**: Automatically detects differences in models, LoRAs, seeds, CFG, clip skip, steps, sampler, and other generation parameters
  - **Neutral visual design**: Subtle blue highlighting for differences, no intrusive badges
  - **Clip Skip field added**: Now displays clip_skip values in comparison view (previously missing)
  - **Array comparison**: Deep comparison for LoRAs arrays with weights
- **LoRA Weight Display**: ImageModal and ImagePreviewSidebar now display LoRA weights when available (e.g., `style_lora_v1.safetensors (0.8)`), providing better visibility of LoRA strength used in generation
- **Shared LoRA Extraction Helper**: Added `extractLoRAsWithWeights()` utility function in `promptCleaner.ts` to standardize LoRA extraction with weight parsing across all parsers

### Changed

- **Enhanced LoRA Type Support**: Updated `BaseMetadata` interface to support both string and detailed LoRA info (`LoRAInfo`) with `name`, `model_name`, `weight`, `model_weight`, and `clip_weight` fields for comprehensive LoRA metadata handling
- **LoRA Weight Extraction**: All parsers (Automatic1111, Forge, SDNext, Fooocus, EasyDiffusion, DreamStudio, InvokeAI) now extract LoRA weights from `<lora:name:weight>` syntax and return structured `LoRAInfo` objects instead of plain strings
- **InvokeAI LoRA Weight Support**: InvokeAI parser now extracts weights from both prompt tags (`<lora:...>`, `<lyco:...>`) and InvokeAI's native metadata structure `{ model: { name }, weight }`
- **Preserve Original Prompts**: Removed automatic stripping of `<lora:...>` tags from prompts to preserve the user's original prompt text exactly as written. LoRAs are still extracted separately to the dedicated LoRAs field
- **ComfyUI Hybrid Parser Architecture**: Parser now uses a priority-based extraction system: (1) MetaHub chunk (instant, zero dependencies), (2) Graph traversal (fallback for standard ComfyUI exports), (3) Regex extraction (last resort). This eliminates the maintenance burden of updating nodeRegistry for new custom nodes
- **A1111 API Resource Fetching**: A1111 client now fetches and caches model and LoRA lists to power selection in the generation UI
- **Prioritized MetaHub Chunk Detection**: PNG parser now prioritizes MetaHub chunk detection for faster parsing of images saved with MetaHub Save Node
- **Async Parser Support**: Updated ParserModule interface to support asynchronous parsers for better performance

### Improved

- **ComfyUI Parsing Performance**: Images saved with MetaHub Save Node now parse instantly without graph traversal, reducing parsing time from ~50-100ms to <5ms per image (10-20x faster)
- **Future-Proof ComfyUI Support**: Parser works with ANY ComfyUI custom node when using MetaHub Save Node, no nodeRegistry updates required
- **Zero NodeRegistry Maintenance**: MetaHub chunk extraction bypasses the need to reverse-engineer `widget_order` for new custom nodes, solving the long-standing maintenance burden documented in DEVELOPMENT.md

### Technical Improvements

- Created `utils/metadataComparison.ts` with LCS-based word-level diff algorithm for intelligent prompt comparison
- Enhanced metadata display helpers: `formatGenerationTime()`, `formatVRAM()` with GPU percentage calculation
- Improved tag normalization and deduplication before import from MetaHub Save Node
- Fixed timing issues: tags now imported after images are added to store (flushPendingImages)
- Docker build improvements with LICENSE file inclusion and normalized image tags
- Updated CLI documentation with new output contracts and performance usage examples

## [0.10.5] - 2025-12-16

### Major Performance Improvements

- **3-5x Faster Loading**: Batch IPC operations reduce 1000+ individual calls to a single batch in cache loading and file operations
- **40-60% Fewer Re-renders**: Granular Zustand selectors optimize component updates across App.tsx, ComparisonModal.tsx, and ImageGrid.tsx
- **Phase B Optimizations**: Metadata enrichment now ~13ms per file (down from ~30ms) with header-based dimension reading, batch tuning, and optimized buffer reuse
- **Smoother Navigation**: Bounded thumbnail queue with stale request cancellation prevents outdated jobs from overwriting newer loads

### Added

- **Compare Modes: Slider & Hover**: New comparison modes alongside side-by-side: drag a divider to reveal each image or hover to flip between them, selectable via the mode toggle in the comparison header.
- **Mode-Aware Sync Controls**: Sync toggle is now clearly tied to side-by-side mode, with contextual hints per mode.

### Changed

- **Bounded Thumbnail Queue**: Thumbnail loading now uses a max-concurrency queue with cancellation of stale requests, preventing outdated jobs from overwriting newer loads during rapid navigation.
- **Debounced Full-Image Fallbacks**: Grid and table views delay heavy fallback reads by ~180ms when thumbnails aren't ready, reducing bursty I/O when paginating quickly.
- **Phase B Header Dimensions**: Metadata enrichment reads PNG/JPEG dimensions directly from file headers, skipping full image decode for width/height.
- **Phase B Batch Tuning**: Larger enrichment batches, timed dirty-chunk flushing, and parallel cache rewrites cut IPC/disk churn during metadata extraction.
- **Phase B Throughput Gains**: Optimized buffer reuse and looser flush thresholds dropped average Phase B time per file to ~13 ms on test sets

### Performance

- **Batch Path Joins**: Implemented batch IPC handler `join-paths-batch` for path joining operations, reducing 1000+ individual IPC calls to a single batch call in cache loading and file handle operations (3-5x faster).
- **Reduced JSON Operations**: Optimized `fileIndexer.ts` to skip `JSON.stringify` for empty rawMetadata objects, avoiding unnecessary serialization overhead.
- **Component Memoization**: Added `React.memo` to `Sidebar.tsx` and `ImagePreviewSidebar.tsx` components to prevent unnecessary re-renders when props haven't changed.
- **Granular Store Selectors**: Refactored `App.tsx`, `ComparisonModal.tsx`, and `ImageGrid.tsx` to use granular Zustand selectors instead of mass destructuring, reducing unnecessary re-renders by 40-60%.
- **Optimized ImageCard Memoization**: Replaced expensive `JSON.stringify()` tag comparison with efficient `join()` method in `ImageGrid.tsx`, improving grid rendering performance.
- **Memoized ImageTableRow**: Added `React.memo` with custom comparison to `ImageTableRow` component, preventing unnecessary re-renders in table view.
- **Optimized Table Sorting**: Wrapped `applySorting` function in `useCallback` to avoid recreation on every render, improving sorting performance for large datasets.
- **Throttled Drag-to-Select**: Implemented `requestAnimationFrame` throttling for drag-to-select intersection calculations, providing smoother UX without UI blocking.
- **Debounced Filter Inputs**: Added 300ms debounce to advanced filter inputs, reducing filter recalculations by ~70% during user input while maintaining responsive UI.

## [0.10.4] - 2025-12-10

### Added

- **GitHub Action: License Key Generator**: New workflow `Generate license key` that uses the repository secret `IMH_LICENSE_SECRET` to produce customer keys via Actions UI without exposing the secret locally.

### Changed

- **Build Guard for Licenses**: Builds now fail early if `IMH_LICENSE_SECRET` is missing or still the placeholder, preventing broken Pro activations in shipped binaries.

### Fixed

- **ComfyUI Compressed Workflow Parsing**: Fixed ComfyUI prompt parsing from compressed iTXt PNG chunks and added case-insensitive workflow detection for better compatibility.
- **PNG iTXt Decompression**: Ensure deflate chunks are copied into a real `ArrayBuffer` before piping through `DecompressionStream`, avoiding `SharedArrayBuffer`/Blob type errors in builds.
- **Zlib Fallback**: Use dynamic `import('zlib')` in the renderer fallback path to keep eslint happy and avoid `require` in ESM.

### Developer

- **WebCrypto License Validation**: License validation now runs in the renderer using WebCrypto, with Node fallback for CLI/scripts, removing the browser `crypto` externalization error.

## [0.10.3] - 2025-12-09

### Added

- **Opt-in Pro Trial Trigger**: Trial now starts only when the user opts in after attempting a Pro feature, preventing silent trial burn.
- **Pro Badges & Gating**: Added subtle PRO badges to Pro-only actions (including context menu A1111 actions and comparison) with tooltip cues when locked.
- **Persistent Status Indicator**: Header now shows Free / Pro Trial / Pro License / Expired with color cues and click-through to license settings.
- **License Deep-Link**: Header status opens Settings directly to the License section for quicker activation and purchases.

### Changed

- **Trial Reset for 0.10.x Users**: One-time migration resets previously auto-started trials to Free; users can start a fresh 7-day trial.

### Fixed

- **Thumbnail Flashing During Indexing**: Batching cached image inserts and debouncing filter updates to stop rapid re-renders while keeping the grid usable mid-indexing (notably improves Linux/AppImage experience).
- **ComfyUI Multiline Prompts**: Extract prompts when `PrimitiveStringMultiline`/`String (Multiline)` feeds `CLIP Text Encode`, so prompts from those workflows show up instead of “(there is no prompt)”.

## [0.10.2] - 2025-12-08

### Fixed

- **Analytics Blank Screen**: Prevented Analytics dashboard crash when metadata contains non-string model/LoRA/scheduler values by normalizing inputs and hardening string truncation.

### Added

- **Generate Variation from ImageCompare Panel**

## [0.10.1] - 2025-12-07

### Added

- **Offline License Activation**: Added support for offline license activation with manual key entry for users without internet access or firewall restrictions
- **Pro Purchase Links**: Added direct links to purchase Pro licenses in the header and licensing interface for easier access

### Fixed

- **Refresh Performance**: Fixed folder refresh to reuse Phase A catalog data, significantly improving refresh speed by skipping redundant file system scans

## [0.10.0] - 2025-12-04

### Added

- **A1111 Image Generation Integration**: Revolutionary new feature that enables direct image generation from Image MetaHub using Automatic1111 API:
  - "Generate Variation" button in ImageModal and ImagePreviewSidebar
  - Full-featured generation modal with editable prompts, negative prompts, CFG Scale, Steps, and Seed control
  - Support for both fixed and random seed generation
  - Real-time generation status feedback and progress tracking
  - Seamless workflow: browse images → customize parameters → generate variations directly within the app
  - Transforms Image MetaHub from a viewer/organizer into a complete AI image generation workflow tool
  - Real-time progress tracking in footer with polling of A1111's `/sdapi/v1/progress` endpoint every 500ms for live updates
  - Shows total batch progress (e.g., "2/3" for batch generations, "67%" for single images)
  - Green-themed progress indicator distinct from blue enrichment progress
  - Automatically clears 2 seconds after generation completes
  - Progress bar persistent across all app navigation
  - Resizable prompt fields: Generate Variation modal prompt textareas support vertical resizing by dragging the bottom-right corner for better handling of long prompts

- **Tags System**: Comprehensive tagging system for organizing and filtering images:
  - Add custom tags to images with lowercase normalization to prevent duplicates
  - Tag filtering with OR logic (matches ANY selected tag) consistent with model/LoRA filters
  - Tag autocomplete showing top 5 existing tags when typing in ImageModal
  - Tag search input (appears when folder has > 5 tags) to quickly find specific tags
  - Visual tag display on image cards (shows first 2 tags + counter for remaining)
  - Full tag management in ImageModal with add/remove capabilities
  - Bulk tag operations for adding/removing tags from multiple images at once
  - Tag counts showing number of images per tag in current folder
  - Selected tags counter with clear button to reset all tag filters

- **Favorites System**: Mark and filter favorite images with star icons:
  - Star button on image cards (visible on hover, always visible when favorited)
  - "Show Favorites Only" filter toggle in sidebar
  - Favorite count badge showing number of favorites in current folder
  - Yellow star icon with fill state for visual feedback
  - Bulk favorite operations for marking multiple images at once
  - Persistent favorite status across folder reloads

- **Side-by-Side Image Comparison**: Professional comparison tool for analyzing image quality differences:
  - Compare 2 images side-by-side with synchronized zoom and pan controls
  - Three entry points: Footer button (when 2+ images selected), Context menu ("Select for Comparison"), ImageModal ("Add to Compare")
  - Synchronized zoom with toggle control (press `S` to enable/disable sync)
  - Collapsible metadata panels that expand/collapse together for both images
  - Full-screen modal with responsive layout (side-by-side on desktop, stacked on mobile)
  - Keyboard shortcuts: `Escape` to close, `S` to toggle sync, `Space` to swap images
  - Visual indicator shows "Compare #1" badge when first image is selected via context menu
  - Built with `react-zoom-pan-pinch` for smooth zoom/pan gestures including mobile pinch-to-zoom
  - Perfect for comparing upscalers, checkpoints, samplers, or generation parameters

- **Enhanced Image Selection**: Multiple intuitive ways to select images without keyboard modifiers:
  - Clickable checkbox in top-left corner of each image (appears on hover, always visible when selected)
  - Drag-to-select: Click and drag on empty grid area to draw a selection box
  - Selection box shows semi-transparent blue overlay with all intersecting images selected
  - Shift+Drag to add to existing selection instead of replacing it
  - Maintains existing Ctrl+Click and Shift+Click selection methods
  - Visual feedback with blue checkmark icon when images are selected

- **Smart Conditional Rendering**: Tags & Favorites sidebar section only appears when current folder contains tagged or favorited images, keeping UI clean and relevant

- **IndexedDB Persistence**: Upgraded IndexedDB to v2 with new `imageAnnotations` store:
  - Separate storage for user annotations (favorites, tags) independent of metadata
  - Multi-entry index on tags for efficient tag-based queries
  - Index on `isFavorite` for fast favorite filtering
  - Auto-load annotations on app startup
  - Denormalization pattern: annotations stored separately but copied to `IndexedImage` for optimal read performance

- **Multiple Themes & Light Mode**: Comprehensive theming system with multiple color schemes:
  - Light mode for bright environments with optimized contrast and readability
  - Multiple dark themes including the original dark theme and alternative dark variants
  - Theme switcher in settings for easy switching between themes
  - Persistent theme preference stored locally
  - All UI components adapted to support multiple themes seamlessly

### Technical Improvements

- Created `services/imageAnnotationsStorage.ts` following established storage patterns from `folderSelectionStorage.ts`
- Enhanced `useImageStore` with annotations state management and filtering integration
- Implemented `applyAnnotationsToImages()` helper to ensure annotations persist across image state updates
- Added batch operations (`bulkSaveAnnotations`, `bulkToggleFavorite`, `bulkAddTag`, `bulkRemoveTag`) for performance
- Integrated favorites and tags filters into existing `filterAndSort()` pipeline
- Used `React.useMemo` for tag counting optimization in `TagsAndFavorites` component
- Maintained backward compatibility with existing IndexedDB v1 folderSelection store

## [0.9.6-rc] - 2025-11-29

### Fixed

- **Critical Search Crash**: Fixed application crash when searching with multiple folders due to non-string values in models/loras arrays. Added comprehensive type guards in search, filter, and enrichment logic to handle all edge cases robustly.
- **LoRA Categorization (Issue #45)**: Fixed LoRAs appearing incorrectly in the Models dropdown filter. InvokeAI parser now properly excludes LoRA fields during model detection, ensuring clean separation between Models and LoRAs.
- **Image Flickering During Indexing**: Fixed images reloading/flickering when viewing in modal during Phase B metadata enrichment. Implemented `React.memo` with custom prop comparator and memoized callbacks to prevent unnecessary component re-renders when other images are being indexed.
- **Cache Reset Crash**: Fixed blank screen with `ERR_CACHE_READ_FAILURE` after clearing cache. Now performs complete app restart using `app.relaunch()` instead of `window.reload()`, ensuring clean state recovery.
- **Console Warnings**: Fixed excessive PNG debug console messages and maximum update depth warning in `useImageStore`.
- **Thumbnail Performance**: Fixed slow thumbnail loading and misaligned header items during indexing.
- **Pagination Input**: Fixed pagination input field not responding to Enter key press.

### Added

- **Copy Prompt Button**: Added quick copy prompt button to image grid for faster workflow copying.
- **Copy Seed Button**: Added hover-activated copy button to Seed field in ImageModal for quick seed copying.
- **Open Cache Directory**: New option in Settings to open cache directory in system file explorer for manual cache inspection.
- **Analytics Dashboard Redesign**:
  - Vertical bar charts for Models, LoRAs, and Samplers with angled labels for better readability
  - Resolution distribution with side-by-side pie chart and percentage list with color indicators
  - Mobile-responsive design with stacked charts on small screens
- **Filenames in Grid**: New option in display settings to show filenames below thumbnails in grid view.
- **Cache Reset Functionality**: Comprehensive cache and storage reset tool that clears:
  - Electron disk caches (metadata, thumbnails)
  - IndexedDB databases
  - `localStorage` and `sessionStorage`
  - Zustand store state and persistence  
    Now triggers complete app restart for clean recovery.
- **ComfyUI Parser Enhancements**:
  - Added support for SDXL Loader and Unpacker nodes
  - Parser now skips muted nodes in terminal node search
  - Improved LoRA stack widget handling

### Improved

- **Simplified Search**: Removed search field dropdown – search now always queries across all fields (prompt, model, LoRA, seed, settings) by default. Search bar now occupies full sidebar width for better UX.
- **Case-Insensitive Sorting**: All filter dropdowns now sort naturally (alfa → Amarelo → Azul) regardless of case.
- **Phase B Progress Visibility**: Enhanced Phase B progress bar display with throttled updates (1000ms) and 2-second visibility after completion.
- **Indexing Concurrency**: Increased default Phase B concurrency from 4–8 to 8 workers with configurable maximum of 16 (previously 8) for faster metadata enrichment.
- **Fullscreen Handling**: Refactored fullscreen toggle functionality in ImageModal for better Electron integration and streamlined event listeners.

### Changed

- **Dependencies Cleanup**: Removed unused dependencies (`cbor-web`, `react-masonry-css`, `cross-env`, `react-virtualized`) reducing bundle size.

## [0.9.5] - 2025-11-08

### Added

- **Configurable Indexing Concurrency**: Added "Parallel workers" control in Settings to allow users to tune metadata enrichment throughput. Auto-detects optimal default based on CPU cores (up to 8, configurable to 16).
- **Refined Folder Tree**: Implemented tri-state folder checkboxes with inherited selection rules, making it easy to combine root folders with individual subfolders.
- **Persistent Folder Visibility**: Folder inclusion state now survives restarts through IndexedDB-backed storage, ensuring directory preferences stick between sessions.
- **Updated Branding**: Replaced the stock assets with the new `logo1.svg` splash illustration and matching application icon for Windows builds.

### Changed

- **Default Subfolder Scanning**: Recursive scanning is now enabled by default and enforced on first-run to provide a complete library immediately.
- **Simplified Folder Selector**: Removed the initial "Scan Subfolders" toggle—subfolder indexing is always on and folder visibility is now managed directly from the sidebar tree.
- **Unified Version Display**: Updated all visible version strings (header, welcome screen, Electron window title, CLI, and status bar) to `0.9.5`.

### Fixed

- Resolved folder selection inconsistencies that hid images when expanding directories by introducing tri-state hierarchy rules and persistent IndexedDB-backed folder selection state.
- Addressed directory selection regressions where newly expanded subfolders could hide their images until the view was refreshed.

### Performance Improvements

- **Optimized Indexing Phase B**:
  - Propagated file size, type, and birthtime details from Electron's directory listing through the entire indexing pipeline to eliminate per-file IPC calls for stat information during enrichment phase.
  - Increased enrichment batch size from 128 to 256 to reduce cache flushes while maintaining UI responsiveness.
  - Skip unnecessary Easy Diffusion sidecar reads when metadata is already detected from PNG chunks.
  - Muted verbose debug logs (`[PNG DEBUG]`, `[FILE DEBUG]`, `[SwarmUI DEBUG]`) in production builds to reduce console overhead.
  - These optimizations reduce Phase B overhead without affecting processing logic or making phase B optional.

## [0.9.4] - 2025-10-20

### Fixed

- **CRITICAL Linux Bug**: Fixed images not displaying on Linux systems when selecting root + subfolders. The issue was caused by hardcoded Windows path separators (`\`) that didn't match Linux paths (`/`). Now automatically detects and uses the correct path separator for each platform.
- **Auto-marking Aggressive Behavior**: Fixed subfolders being re-marked automatically every time the folder was expanded. Auto-marking now only happens once (first time the folder is loaded).

### Added

- **Select All / Clear Buttons**: Added bulk selection buttons for subfolders, making it easier to manage large directory trees.

### Improved

- **Compact UI**: Reduced vertical padding on status and action toolbars for better space utilization. (Thanks to [Taruvi](https://github.com/Taruvi) for the suggestion)
- **Integrated Status Display**: Moved image count display into the action toolbar to reduce vertical space usage and improve information density.

### Changed

- **Version Display**: Updated version number to 0.9.4 across all UI elements (Header, Window Title, About dialog).

## [0.9.3] - 2025-10-19

### Fixed

- **Critical Bug**: Fixed images not displaying when multiple folders/subfolders were selected. The filtering logic was too restrictive and failed to aggregate images from all selected directories.
- **Sidebar Scroll Issue**: Fixed DirectoryList occupying entire sidebar height when many subfolders were expanded, making filters inaccessible. DirectoryList now shares the sidebar's unified scroll with filters.

### Improved

- **Consistent UI Design**: DirectoryList now follows the same collapsible design pattern as filter sections (Models, LoRAs, Schedulers) with expand/collapse button and item counter.
- **Better Navigation**: Single unified scrollbar for the entire sidebar improves navigation between folders and filters.

## [0.9.2] - 2025-10-19

### Features

- **Redesigned User Interface**: The application has been rebuilt for a more modern, performant, and intuitive experience. The image grid is now faster and more stable, even with tens of thousands of images.
- **Advanced Metadata Filters**: Filter your images with precision. New filters include:
  - **CFG Scale**
  - **Steps**
  - **Image Dimensions** (width and height)
  - **Creation Date**
- **Indexing Control**: Added ability to use application during indexing, pause indexing operations, and cancel indexing processes.
- **Expanded AI Platform Support**: Added metadata parsers for a wide range of new tools:
  - Fooocus
  - SwarmUI
  - Midjourney
  - SD.Next
  - Forge
  - Niji Journey
  - Draw Things
- **Hotkeys and Productivity**: A comprehensive hotkey system has been implemented for power users. Right-click context menus are now available in the image grid, providing quick access to common actions.
- **Subfolder Scanning Control**: You can now toggle whether the application scans through subdirectories, giving you more control over which images are displayed.
- **List View Mode**: Added a new table/list view mode for browsing images, in addition to the standard grid view.
- **"What's New" Changelog**: A changelog modal now appears on the first startup after an update so you can easily see what's new.

### Fixes

- **Improved Performance**: Replaced the image grid rendering engine to fix numerous layout bugs and dramatically improve scrolling performance and stability, especially with large image collections.
- **Filter Persistence**: Fixed an issue where sidebar filters would disappear during a folder refresh.
- **UI Polish**: Corrected various UI issues, including context menus not closing properly.
- **Full Screen**: Fixed full screen mode to properly use the entire screen instead of being limited to the application window.

### Technical Improvements

- Migrated testing framework to Vitest for more robust unit testing.
- Implemented ESLint for improved code quality and consistency.
- Significantly enhanced the ComfyUI parser for more reliable and comprehensive metadata extraction.
- Refactored the parser architecture to be more modular and easily extensible.

## [0.9.1] - 2025-10-08

### Added

- **Right Sidebar Image Preview**: New collapsible sidebar that displays image preview and metadata when hovering over thumbnails in the grid
- **Enhanced Cache Management**: Added "Clear All Cache" button in Settings modal with confirmation dialog and automatic state reset
- **Improved ComfyUI Support**: Enhanced grouped workflow parsing with proper widget value extraction and custom node extractors

### Fixed

- **ComfyUI NaN Parsing**: Fixed "Unexpected token 'N', ...\"changed\": NaN..." JSON parsing errors for ComfyUI workflows with invalid numeric values
- **Cache Clearing**: Fixed cache clearing functionality to properly reset application state and reload the page
- **Grouped Workflows**: Fixed parsing of ComfyUI grouped workflow nodes (e.g., "workflow>Load Model - Flux") by using prompt.inputs data directly
- **Stack Overflow Fix**: Prevented infinite recursion in ImageModal when directory path is undefined
- **CLI Directory Loading**: Fixed command-line directory loading to properly initialize Directory objects

### Changed

- **Version Numbering**: Reset version to 0.9.x series, indicating pre-1.0 beta status

### Technical Improvements

- Enhanced ComfyUI traversal engine with better link following and custom extractors for complex nodes (ttN concat, CFGGuider)
- Improved error handling and validation in ImageModal to prevent crashes
- Better state management and cleanup for orphaned image references

## [1.9.0] - 2025-10-03

### Added

- Multiple Directory Support: Add and manage multiple image directories simultaneously
- New Settings Modal: Configure cache location and automatic update preferences
- Resizable Image Grid: Adjustable thumbnail sizes for better display on high-resolution screens
- Command-Line Directory Support: Specify startup directory via command-line arguments
- Exposed Development Server: Access dev server from local network devices

### Fixed

- Cross-platform path construction issues resolved
- Improved file operations reliability
- Fixed cached image loading problems

## [1.8.1] - 2025-09-30

### Added

- **Subfolder Scanning Control**: Added configurable subfolder scanning with checkbox in folder selector and toggle in header, allowing users to choose whether to scan subdirectories or limit to selected folder only

## [1.8.0] - 2025-09-30

### Major Architectural Changes

- **Complete Application Refactoring**: Migrated from monolithic App.tsx to modular architecture with Zustand state management, custom hooks, and component modularization for improved maintainability and LLM-friendliness
- **Parser Modularization**: Split monolithic fileIndexer.ts into modular parsers (InvokeAI, A1111, ComfyUI) with factory pattern for automatic format detection
- **State Management Migration**: All component state migrated to centralized Zustand store (useImageStore.ts) for better predictability and debugging

### New Features

- **Automatic1111 Support**: Full PNG and JPEG metadata parsing with model, LoRA, and generation parameter extraction
- **ComfyUI Support (Partial)**: Workflow detection and basic metadata parsing for ComfyUI-generated images
- **JPEG File Support**: Added support for .jpg/.jpeg files with EXIF metadata extraction using exifr library
- **Advanced Filters**: Range filters for Steps, CFG Scale, Dimensions, and Date with real-time UI updates
- **Right-Click Context Menu**: Copy Prompt, Copy Negative Prompt, Copy Seed, Copy Model options in ImageModal
- **Copy to Clipboard**: Copy actual image files to clipboard for use in other applications
- **File Operations**: "Show in Folder" and "Export Image" functionality with proper cross-platform path handling
- **Multi-Format Support**: Unified filtering system working seamlessly across InvokeAI, A1111, and ComfyUI formats

### Performance Improvements

- **🚀 Record Performance**: Successfully indexed 18,000 images in 3.5 minutes (~85 images/second)
- **Async Pool Concurrency**: 10 simultaneous file operations with memory safety controls
- **Throttled Progress Updates**: UI updates at 5Hz (200ms intervals) to prevent interface freezing
- **Optimized File Processing**: Eliminated duplicate file processing and improved batch reading
- **Memory Management**: File handles instead of blob storage for better memory efficiency

### Technical Improvements

- **Enhanced Metadata Parsing**: Intelligent detection prioritizing ComfyUI workflow > InvokeAI metadata > A1111 parameters
- **Cross-Platform Compatibility**: Improved Electron/browser environment detection and path handling
- **Date Sorting Accuracy**: Uses file creation date (birthtime) instead of modification date for AI-generated images
- **Error Handling**: Comprehensive error handling for malformed metadata and file system operations
- **Console Optimization**: Cleaned up excessive logging for better performance and debugging experience

### Fixed

- **Cache Collision Bug**: Fixed cache system incorrectly treating folders with same names as identical entries, causing unnecessary re-indexing when switching between different folders with similar names
- **Refresh Re-indexing Bug**: Fixed refresh functionality re-indexing entire folders instead of only changed files due to timestamp inconsistency between initial indexing (creation time) and refresh (modification time)
- **Show in Folder Button**: Fixed "Show in Folder" button in image modal interface that was failing due to incorrect async handling and parameter passing
- **Advanced Filters Bug**: Fixed disconnected state between App.tsx and useImageStore preventing filter application
- **Filter Data Extraction**: Corrected sidebar reading from raw metadata instead of normalized IndexedImage properties
- **Range Filter Logic**: Fixed images with undefined steps/cfg being incorrectly included in range filters
- **Export Functionality**: Fixed images being exported to source folder instead of selected destination
- **Image Duplication**: Resolved critical bug causing double processing of files (36k instead of 18k images)
- **Syntax Errors**: Fixed critical syntax errors in electron.mjs preventing app startup
- **Format Detection**: Fixed ComfyUI images with A1111 parameters being incorrectly detected as A1111 format
- **Model Filter Issues**: Enhanced InvokeAI model extraction to work across multiple field names and formats

### Dependencies Updated

- **Tailwind CSS v4**: Updated PostCSS configuration and styling system
- **Zustand v5**: Migrated to latest version with improved TypeScript support
- **exifr Library**: Added for professional JPEG EXIF metadata extraction

## [1.7.6] - 2025-09-28

### Fixed

- **Critical Performance Issue**: Eliminated console logging spam that was generating 40,000+ messages and severely impacting UI responsiveness
- **Image Duplication Bug**: Fixed critical bug where processDirectory was calling getFileHandlesRecursive redundantly, causing 36,884 images to be processed instead of the actual 18,452 files
- **Syntax Errors**: Resolved critical syntax errors in electron.mjs that were preventing the application from starting
- **File Processing**: Corrected image counting logic to prevent double-processing of files

### Technical Improvements

- **Automated Release Workflow**: Added complete automated release system with multi-platform builds (Windows, macOS, Linux)
- **GitHub Actions**: Enhanced CI/CD pipeline for automatic installer generation and release publishing
- **Error Handling**: Improved error handling in file operations and metadata extraction
- **Performance Optimization**: Reduced memory usage and improved startup time

## [1.7.5] - 2025-09-28

### Added

- **Automatic1111 Integration**: Parse PNG metadata from Automatic1111's "parameters" chunk with model, LoRA, and generation parameter extraction
- **Universal Metadata Parser**: Intelligent detection and parsing of different metadata formats based on PNG chunk keywords
- **Enhanced Model Filtering**: Improved model extraction and filtering that works across all supported AI image generation tools
- **Structured Metadata Display**: Redesigned ImageModal with organized fields for Models, LoRAs, Scheduler, Prompt, CFG Scale, Steps, Seed, and Dimensions
- **Export Functionality**: Added TXT and JSON export options for metadata with proper formatting
- **Context Menu**: Right-click image context menu for copy operations and file actions
- **Navigation Controls**: Keyboard shortcuts and UI controls for image navigation (arrow keys, fullscreen mode)
- **Improved File Operations**: Fixed "Show in Folder" functionality to use correct file paths instead of UUIDs

### Technical Improvements

- **Type-Safe Metadata Handling**: New TypeScript interfaces for Automatic1111Metadata and ComfyUIMetadata with proper type guards
- **Dynamic Metadata Extraction**: Re-extraction of models, LoRAs, and schedulers during cache reconstruction for data consistency
- **Backward Compatibility**: Maintained full compatibility with existing InvokeAI metadata and caching system
- **Cross-Format Filtering**: Unified filtering system that works seamlessly across images from different generation tools
- **Workflow Automation**: Improved GitHub Actions workflows with separate jobs for Windows, macOS, and Linux builds
- **Build System Optimization**: Cleaned up duplicate workflow configurations and ensured proper artifact generation

### Fixed

- **Model Filter Issues**: Resolved problem where InvokeAI model filters weren't working due to cache reconstruction using stale metadata
- **Cache Data Consistency**: Fixed cache loading to dynamically re-extract metadata fields instead of using potentially outdated cached values
- **File Path Handling**: Fixed "Show in Folder" and "Copy File Path" to use actual filenames instead of internal UUIDs
- **TypeScript Errors**: Added missing ImageModalProps interface definition
- **Workflow Conflicts**: Removed duplicate macOS and Linux build jobs from main workflow to prevent conflicts
- **UI Regression**: Restored enhanced ImageModal design with structured metadata fields and export functionality

## [1.7.4] - 2025-09-24

## [1.7.4] - 2025-09-24

### Fixed

- **Critical macOS Electron Bug**: Fixed "zero images found" issue on macOS by implementing robust Electron detection and cross-platform path joining
- **IPC Handler Bug**: Fixed critical bug where `listDirectoryFiles` handler wasn't returning success object, causing "Cannot read properties of undefined" errors
- **Excessive Console Logging**: Reduced thousands of repetitive "reading file" messages to essential diagnostic logs only
- **Cross-Platform Path Handling**: Fixed Windows-style path joining (`\`) that broke file access on macOS and Linux

### Added

- **macOS Auto-Updater Configuration**: Added proper entitlements, hardened runtime, and platform-specific error handling for macOS auto-updates
- **Robust Error Handling**: Enhanced validation in frontend to prevent crashes when IPC calls fail
- **Cross-Platform Build Verification**: Comprehensive testing and validation of build configuration for Windows, macOS, and Linux

### Technical Improvements

- **Electron Detection**: More robust detection using multiple checks (`window.electronAPI` + method existence)
- **Path Joining**: Cross-platform compatible path construction using `/` separator
- **Build System**: Verified and corrected electron-builder configuration for all 3 platforms
- **Code Quality**: Improved error handling and validation throughout the application

### Platforms

- **Windows**: NSIS installer with desktop/start menu shortcuts
- **macOS**: DMG packages for Intel and Apple Silicon with proper entitlements
- **Linux**: AppImage for portable distribution

## [1.7.3] - 2025-09-23

### Added

- **Click-to-Edit Pagination**: Click any page number to jump directly to that page for instant navigation
- **Smart Cache Cleanup**: Automatic removal of stale cache entries without full reindexing for faster refresh operations
- **Enhanced Refresh Folder**: Improved incremental indexing that detects new images reliably without performance degradation

### UI Improvements

- **Modern Pagination UI**: Redesigned pagination controls with better error feedback, accessibility, and user experience
- **Complete README Overhaul**: Restructured documentation to emphasize offline-first desktop application with clearer feature organization
- **Streamlined Installation**: Simplified installation instructions focusing on desktop app usage

### Technical Improvements

- **Intelligent Cache Management**: Smart cleanup system that preserves valid cache while removing stale entries for deleted files
- **Consistent PNG Filtering**: Standardized filtering logic across all file detection operations to prevent refresh issues
- **Enhanced User Experience**: Improved navigation and feedback throughout the application

### Fixed

- **Refresh Folder Reliability**: Fixed inconsistent behavior where new images weren't appearing after folder refresh
- **Cache Stale Entry Handling**: Resolved issues with cache containing references to deleted files causing performance problems

## [1.7.2] - 2025-09-23

### Fixed

- **Refresh Folder Bug**: Fixed critical issue where clicking "Refresh Folder" would return 0 results on first click due to stale cache data
- **Cache Validation**: Improved cache validation logic to detect when cached data doesn't match current folder contents
- **Cache Fallback**: Added automatic fallback to full reindexing when cache reconstruction fails but PNG files exist

### Technical Improvements

- Enhanced cache management to prevent showing empty results when folder contents change
- Improved error handling for cache reconstruction failures
- Better user feedback during folder refresh operations
- Optimized refresh logic to use incremental updates when possible instead of full reindexing

## [1.7.1] - 2025-09-20

### Added

- **Fullscreen Viewing**: Added fullscreen functionality to ImageModal with dedicated button, ESC key support, and hover controls
- **Refresh Folder**: Added incremental indexing capability with "Update" button for processing only new images without re-indexing entire collections
- **Enhanced Image Viewing**: Improved image viewing experience with fullscreen mode and clean UI controls

### Technical

- Implemented fullscreen state management in ImageModal component
- Added keyboard event handling for ESC key to exit fullscreen
- Enhanced UI with hover-based controls for better user experience
- Added handleUpdateIndexing function for incremental image processing
- Maintained responsive layout and sidebar visibility in fullscreen mode
- Preserved existing filters and pagination state during incremental updates

## [1.7.0] - 2025-09-20

### Fixed

- **Performance Issue**: Fixed infinite console logging loop that was generating thousands of log entries during file discovery
- **Electron Detection**: Corrected Electron environment detection in `getAllFileHandles` function to properly use Electron APIs instead of browser APIs
- **Caching System**: Added caching mechanism to prevent repeated file discovery calls and improve performance

### Technical

- Enhanced file discovery performance with useRef-based caching
- Reduced excessive console logging in file reading operations
- Improved Electron API detection and usage patterns
- Maintained backward compatibility with browser File System Access API

## [1.6.1] - 2025-09-19

### Added

- **Privacy-First Auto-Updates**: Enhanced auto-updater with user choice controls and manual update checks
- **User Control**: Better update notifications with skip options and user preferences

### Fixed

- **Electron Compatibility**: Fixed "UnknownError: Internal error" when selecting directories in Electron app
- **Cross-Platform File Access**: Implemented proper file system handling for both browser and desktop environments
- **IPC Communication**: Added missing preload.js functions for directory listing and file reading

### Technical

- Enhanced Electron environment detection in `getAllFileHandles` function
- Added `listDirectoryFiles` and `readFile` IPC handlers
- Improved error handling for file system operations
- Maintained backward compatibility with browser File System Access API

## [1.6.0] - 2025-09-19

### Added

- **Enhanced Auto-Updater**: Manual update check functionality with user prompts
- **Show in Folder**: Added ability to show selected images in system file explorer
- **File Explorer Integration**: Cross-platform file explorer opening functionality

### Technical

- Integrated `showItemInFolder` functionality in Electron
- Enhanced UI integration for file operations
- Improved user experience for file management

## [1.5.3] - 2025-09-18

### Added

- **Advanced Filtering**: Steps range slider for precise filtering by inference steps
- **Range Filtering**: CFG Scale and Steps range filtering components
- **Enhanced Filtering UI**: Improved filtering interface with range controls

### Fixed

- **Documentation**: Clarified privacy policies and removed duplicate content in README
- **Board Filtering**: Removed unreliable board filtering due to inconsistent metadata

### Technical

- Implemented `StepsRangeSlider` component for advanced filtering
- Enhanced filtering system with range-based controls
- Improved documentation clarity and organization

## [1.5.2] - 2025-09-17

### Added

- **Board Filtering**: Added filtering by board/workspace information
- **Navigation Controls**: Enhanced image navigation and browsing controls

### Fixed

- **Board Metadata**: Removed board filtering due to unreliable metadata availability
- **Package Dependencies**: Updated and cleaned up package dependencies

### Technical

- Enhanced image browsing functionality
- Improved metadata handling for board information
- Updated dependency management

## [1.5.1] - 2025-09-17

### Added

- **File System Access API**: Enhanced browser compatibility with File System Access API
- **Electron Integration**: Improved Electron app integration and scripts
- **Scheduler Filtering**: Added scheduler type filtering (DPMSolverMultistepScheduler, etc.)
- **Metadata Export**: TXT and JSON export functionality for image metadata

### Fixed

- **Selection Behavior**: Fixed image selection and interaction behavior
- **Documentation**: Updated documentation for new features

### Technical

- Enhanced Window interface for File System Access API support
- Updated package.json with new Electron scripts
- Improved metadata extraction and filtering systems
- Enhanced caching mechanisms and LoRA extraction

## [1.5.0] - 2025-09-17

### Added

- **Multi-Selection**: Added Ctrl+click support for selecting multiple images similar to Windows Explorer
- **Bulk Operations**: Added ability to delete multiple selected images at once from the main grid
- **Selection Toolbar**: Added selection counter and bulk action toolbar when images are selected
- **Visual Feedback**: Selected images now show blue ring and checkmark overlay

### UI Improvements

- **Simplified Modal Controls**: Redesigned image modal with cleaner interface
- **Inline File Actions**: Rename and delete buttons now appear as small icons next to filename
- **Export Dropdown**: Combined TXT and JSON export into a single dropdown menu
- **Better Visual Hierarchy**: Improved spacing and visual organization of modal elements
- **Keyboard Navigation**: Enhanced keyboard shortcuts and dropdown interactions

### User Experience

- **Windows-like Selection**: Familiar multi-selection behavior matching Windows file explorer
- **Quick Actions**: Faster access to common file operations with simplified UI
- **Bulk Management**: Efficient handling of multiple images for organization workflows
- **Cleaner Interface**: Reduced visual clutter while maintaining all functionality

## [1.4.0] - 2025-09-17

### Added

- **File Management**: Added rename and delete functionality for image files (Electron app only)
- **Rename Files**: Click rename button in image modal to change filename with validation
- **Delete Files**: Delete images with confirmation dialog, files are moved to system trash/recycle bin
- **File Operations**: Added secure IPC communication between renderer and main process for file operations

### UI Improvements

- Added rename and delete buttons in image detail modal with clear icons and colors
- Rename dialog with inline text input and validation feedback
- Confirmation dialogs for destructive operations
- Disabled state management during operations to prevent conflicts

### Technical

- Created fileOperations service for handling file management
- Enhanced Electron IPC handlers with proper file path resolution
- Added proper error handling and user feedback for file operations
- File operations are desktop-only for security reasons

## [1.3.0] - 2025-09-17

### Added

- **Metadata Export**: Added export buttons in image modal to save metadata as TXT or JSON files
- **TXT Export**: Readable text format with organized sections for models, LoRAs, scheduler, and complete metadata
- **JSON Export**: Structured JSON format with export info, extracted data, and raw metadata

### UI Improvements

- Added export buttons with distinctive icons and colors in image detail modal
- Enhanced modal layout to accommodate new export functionality

## [1.2.0] - 2025-09-17

### Added

- **Scheduler Filtering**: Added new filter option to search images by scheduler type (DPMSolverMultistepScheduler, EulerDiscreteScheduler, etc.)

### UI Improvements

- Added scheduler dropdown filter alongside model and LoRA filters
- Enhanced filter extraction system to parse scheduler metadata from images
- Improved filter layout and accessibility

## [1.1.0] - 2025-09-17

### Added

- **Intelligent Cache System**: Implemented proper incremental cache updates
- **Enhanced LoRA Extraction**: Robust parsing of complex LoRA object structures
- **Performance Optimization**: Subsequent directory loads now take ~10 seconds instead of 3-4 minutes

### Fixed

- **Cache Invalidation Bug**: Cache was being cleared on every directory selection
- **LoRA Filter Broken**: LoRAs were appearing as `[object Object]` instead of readable names
- **Unnecessary Reindexing**: Application now properly detects and processes only new images

### Changed

- **Cache Logic**: Restructured cache validation and update flow
- **Metadata Parsing**: Improved extraction of nested object properties in LoRA metadata
- **Error Handling**: Better validation of extracted metadata values

### Technical Improvements

- Incremental cache updates instead of full reindexing
- Enhanced object property traversal for complex metadata structures
- Optimized file handle management for large collections
- Improved memory efficiency during indexing

### Performance

- **Initial Load**: 3-4 minutes (unchanged)
- **Subsequent Loads**: ~10 seconds (previously 3-4 minutes)
- **New Image Detection**: Only processes new/changed files
- **Memory Usage**: Reduced memory footprint for large collections (17k+ images)

## [1.0.0] - 2025-09-17

### Added

- Initial release
- Local directory browsing with File System Access API
- PNG metadata extraction (InvokeAI format)
- Full-text search across image metadata
- Model and LoRA filtering
- Thumbnail support (WebP thumbnails)
- Responsive grid layout with pagination
- Image modal with detailed metadata view
- Basic caching system with IndexedDB
- Intermediate image filtering

### Features

- React 18 + TypeScript frontend
- Vite build system
- Browser-based file system access
- Client-side metadata parsing
- Responsive design for desktop
