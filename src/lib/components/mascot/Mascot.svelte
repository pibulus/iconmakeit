<script>
	import { onMount, onDestroy, createEventDispatcher } from 'svelte';
	import { browser } from '$app/environment';

	import './mascot-animations.css';
	import { ANIMATION_STATES, CSS_CLASSES, PULSE_CONFIG, EYE_CONFIG } from './animationConfig.js';

	import { mascotState, theme as localTheme } from './stores/index.js';
	import { getThemeNames, FALLBACK_THEME } from './mascotTheme.js';
	import { animationService, blinkService } from './services/index.js';
	import { forceReflow } from './utils/animationUtils.js';
	import { initialMascotAnimation } from './actions/initialMascotAnimation.js';
	import { createEyeTracking } from './eyeTracking.js';
	import { getGradientId } from './gradients.js';
	import { buildMascotPersonality } from './personality.js';
	import { getAccessory, accessoryBehaviorNudges } from './accessories.js';
	import { accessoryFitTransform, CHARACTER_ANCHORS } from './anchors.js';
	import { getCharacterUrl } from './characters.js';
	import { resolveBehavior, getBehavior } from './behaviors.js';

	const dispatch = createEventDispatcher();

	// Sustained "engaged" state (was isRecording). DrShrink: compressing in progress.
	export let active = false;
	// Transient "working" state (was isProcessing). DrShrink: encoding step running.
	export let busy = false;
	// Pauses all animation (was the appActive coupling). App drives blur/offscreen.
	export let paused = false;
	export let debug = false;
	export let debugAnim = false;
	export let seed = 0;
	export let externalTheme = null;
	export let width = '100%';
	export let height = '100%';
	export let opacity = 1;
	export let scale = 1;
	// Renders a <button> when true, a decorative element when false (was `clickable`).
	export let interactive = true;
	// Accessible label for the interactive button.
	export let ariaLabel = 'Mascot';
	// "New hat" — accessory name(s) from accessories.js. Accepts a single name
	// (e.g. 'top-hat') OR an array (['sombrero','moustache']) to stack accessories.
	export let accessory = 'none';
	// Per-mascot vertical nudge for the accessory (1024-space units) — legacy seed.
	export let accessoryOffsetY = 0;
	// Placement controls (drive the X/Y/Rotate sliders). All accessories move as a
	// group. accessoryX/Y are 1024-space offsets, accessoryRotate is degrees.
	export let accessoryScale = 1;
	export let accessoryX = 0;
	export let accessoryY = 0;
	export let accessoryRotate = 0;
	// Silhouette anchors (anchors.js shape: { headTop, faceCenter, chin, scale }).
	// Auto-fits each accessory to the CURRENT silhouette — a hat lands on the
	// crown of a star just like on the ghost. Pass from autoAnchors(bbox) for
	// custom art; named characters fall back to CHARACTER_ANCHORS. Null = the
	// reference position (accessories render where they were authored).
	export let anchors = null;
	// Which character art to render (art/<name>.svg). Default: first available.
	export let character = 'ghost';

	// Per-mascot behavior — individuation via MOTION (blink/eye-follow/colour), not geometry.
	// Pass a behavior-overrides object (partial, from the tuner) to override the character's
	// named profile; null = use the character's profile (BEHAVIOR_PROFILES[character]).
	export let behavior = null;
	const mascotInstanceId = Symbol('mascot-instance');
	let mascotSvg;
	let spinPivotElement;
	let wobbleGroupElement;
	let leftEye;
	let rightEye;
	let backgroundElement;
	let lastActiveState = false;
	let currentTheme = FALLBACK_THEME; // Initialize immediately to prevent black silhouette flash
	let themeStore = externalTheme || localTheme;
	let unsubscribeTheme;
	let eyeTracker;
	let fullyReady = false; // Single initialization flag - prevents ALL rendering until ready
	let readyRafId = null; // Track RAF for cleanup
	let personalityStyle = '';
	// Themes are whatever the app registered via defineMascotThemes().
	$: validThemes = new Set(getThemeNames());

	// === REACTIVE DECLARATIONS ===
	// All reactive logic gated by fullyReady to prevent cascade during initialization
	$: animationsEnabled = !paused;
	$: animationClass = animationsEnabled ? 'animations-enabled' : 'animations-paused';
	$: gradientId = getGradientId(currentTheme);
	// Normalize accessory to a list of {svg, anchor} entries (supports a single
	// name or an array of names for stacking, e.g. sombrero + moustache). Each
	// entry keeps its anchor kind so it can be fitted to the silhouette
	// independently — the hat snaps to the crown, the moustache to the chin.
	$: accessoryList = (Array.isArray(accessory) ? accessory : [accessory])
		.filter((name) => name && name !== 'none')
		.map((name) => getAccessory(name))
		.filter((a) => a.svg);
	// Resolved anchor set: explicit prop wins; named characters use their
	// registered anchors; otherwise the reference (identity) position.
	$: resolvedAnchors = anchors || CHARACTER_ANCHORS[character] || null;
	$: mascotPathsUrl = getCharacterUrl(character);

	// Live behavior tuning: when the tuner sliders (or character/ACCESSORIES)
	// change, push the new blink config to the running blink service so the
	// preview updates without a remount. Worn accessories nudge the behavior
	// (crown = regal stillness, party hat = blinky) — the hat changes him even
	// in design mode. Merge order: profile → hat nudges → user sliders.
	// (Eye-tracking intensity is applied at init; blink frequency/speed is the visible knob.)
	$: hatNudges = accessoryBehaviorNudges(Array.isArray(accessory) ? accessory : [accessory]);
	$: if (fullyReady && browser) {
		const beh = { ...getBehavior(character), ...hatNudges, ...(behavior || {}) };
		blinkService.setActiveBlinkConfig(resolveBehavior(beh).blink);
	}
	$: specialAnimationClass =
		$mascotState.current === ANIMATION_STATES.EASTER_EGG && $mascotState.specialAnimation
			? `mascot-special-${$mascotState.specialAnimation}`
			: '';
	$: mascotLabel = interactive ? ariaLabel : undefined;

	// React to active state changes ONLY when fully ready
	$: if (fullyReady && browser && active !== lastActiveState) {
		mascotState.setRecording(active);
		lastActiveState = active;
	}

	$: if (fullyReady && browser) {
		mascotState.setProcessing(busy);
	}

	// Theme changes trigger visual updates ONLY when fully ready
	// NOTE: CSS variables now injected at layout level, so no injection needed here
	$: if (fullyReady && currentTheme && mascotSvg && browser) {
		applyThemeChanges();
	}

	function setDebugMode() {
		if (browser) {
			mascotState.setDebug(debug);
		}
	}

	// Watch for changes to externalTheme prop in a safer way
	function setupThemeSubscription() {
		// Clean up previous subscription if it exists
		if (unsubscribeTheme) unsubscribeTheme();

		if (typeof externalTheme === 'string') {
			currentTheme = validThemes.has(externalTheme) ? externalTheme : FALLBACK_THEME;
			unsubscribeTheme = null;
			return;
		}

		// Update the theme store reference
		themeStore =
			externalTheme && typeof externalTheme.subscribe === 'function' ? externalTheme : localTheme;

		unsubscribeTheme = themeStore.subscribe((value) => {
			currentTheme = validThemes.has(value) ? value : FALLBACK_THEME;
		});
	}

	// Apply theme changes when they occur
	// NOTE: CSS variables are now injected at layout level (+layout.svelte)
	// This function only handles visual reflow to ensure smooth transitions
	function applyThemeChanges() {
		if (!browser || !mascotSvg || !currentTheme) return;

		const svgElement = mascotSvg.querySelector('svg');
		if (!svgElement) return;

		// Force a reflow to ensure CSS transitions apply correctly
		forceReflow(svgElement);

		// Get the shape element
		const shapeElem = svgElement.querySelector('.mascot-shape');
		if (shapeElem) {
			// Force shape animation restart
			forceReflow(shapeElem);
		}

		// Log theme change if in debug mode
		if (debug) {
			console.log('[Mascot] Theme changed, reflow applied');
		}
	}

	// Clean up on destroy - ensure all animation resources are cleared
	onDestroy(() => {
		// Cancel pending RAF
		if (readyRafId) {
			cancelAnimationFrame(readyRafId);
			readyRafId = null;
		}

		// Clean up theme store subscription
		if (unsubscribeTheme) {
			unsubscribeTheme();
		}

		// NOTE: No mascot style element to remove - CSS variables now managed at layout level

		// Reset mascot state
		mascotState.setWobbleTarget(null, mascotInstanceId);
		mascotState.reset(mascotInstanceId);
	});

	// Public methods to expose animation controls
	export function pulse() {
		// Squash-and-recover heartbeat. Applied to the wobble GROUP, not the
		// button/svg — their class attributes are reactive template strings, so
		// Svelte rewrites them on any state tick and silently wipes externally
		// added classes (the bug that made pulse() a no-op for months). The
		// group's class is static, and the wobble runs on the pivot above it,
		// so squish + lean compose instead of fighting.
		if (wobbleGroupElement) {
			animationService.applyPulseEffect(wobbleGroupElement, PULSE_CONFIG.DURATION);
		}
	}

	export function startThinking() {
		// Transition to thinking state
		mascotState.setAnimationState(ANIMATION_STATES.THINKING);
		mascotState.setProcessing(true);
	}

	export function stopThinking() {
		// Transition to idle state
		mascotState.setAnimationState(ANIMATION_STATES.IDLE);
		mascotState.setProcessing(false);
	}

	// Trigger a reaction blink burst. `intensity` scales the effect (was textLength).
	// DrShrink: react(bytesSaved); ZipList: react(itemsAdded).
	export function react(intensity = 0) {
		blinkService.reactToTranscript({ leftEye, rightEye }, intensity);
	}

	// Handle click on the mascot — app-neutral: emit an `activate` event, and
	// give an immediate DIRECTIONAL squish (poke his left side, he leans right)
	// so every poke lands with jelly physics even before the app responds.
	// `side` rides the event detail so the app can pitch a boop to match.
	function handleClick(e) {
		if (!interactive) return;
		let side = Math.random() < 0.5 ? 'left' : 'right';
		if (e && typeof e.clientX === 'number' && mascotSvg) {
			const r = mascotSvg.getBoundingClientRect();
			side = e.clientX < r.left + r.width / 2 ? 'left' : 'right';
		}
		squishFrom(side);
		pulse();
		dispatch('activate', { side });
	}

	// Poked-from-a-side lean: reuse the existing wobble keyframes, away from
	// the poke (poked on the left → tips right). Class-swap so rapid pokes
	// restart the animation instead of ignoring it.
	let squishTimer;
	function squishFrom(side) {
		const el = spinPivotElement;
		if (!el) return;
		const cls = side === 'left' ? 'wobble-right' : 'wobble-left';
		el.classList.remove('wobble-left', 'wobble-right');
		forceReflow(el); // restart the keyframe on rapid pokes
		el.classList.add(cls);
		clearTimeout(squishTimer);
		squishTimer = setTimeout(() => el.classList.remove(cls), 450);
	}

	// Setup on mount with simplified initialization sequence
	onMount(() => {
		// Set initial values to prevent unnecessary updates
		lastActiveState = active;

		// CRITICAL: Setup theme subscription FIRST to ensure currentTheme is correct
		// This happens before setting fullyReady to prevent theme change flash
		setDebugMode();
		setupThemeSubscription();

		if (browser) {
			const personality = buildMascotPersonality({ seed });
			personalityStyle = personality.style;

			// Initialize element references for services
			const elements = {
				mascotSvg,
				leftEye,
				rightEye,
				backgroundElement
			};

			mascotState.setWobbleTarget(spinPivotElement, mascotInstanceId);

			// Initialize animation services
			const cleanupAnimations = animationService.initAnimations(elements, {
				seed,
				theme: currentTheme
			});

			// Initialize blink service
			// Resolve this mascot's behavior (named profile + worn-accessory nudges
			// + any live overrides from the tuner)
			const beh = { ...getBehavior(character), ...hatNudges, ...(behavior || {}) };
			const resolved = resolveBehavior(beh);

			const cleanupBlinks = blinkService.initBlinking(elements, {
				seed,
				blink: resolved.blink // blink frequency/speed/double-chance per behavior
			});

			// Initialize Eye Tracking Service — eye-follow intensity scales with behavior
			eyeTracker = createEyeTracking({
				debug: debug, // Pass the debug prop
				eyeSensitivity: Math.min(1, EYE_CONFIG.SMOOTHING * (beh.eyeSmoothing ?? 1)),
				maxDistanceX: EYE_CONFIG.X_DIVISOR,
				maxDistanceY: EYE_CONFIG.Y_DIVISOR,
				maxXMovement: EYE_CONFIG.X_MULTIPLIER * (beh.eyeTracking ?? 1),
				maxYMovement: EYE_CONFIG.Y_MULTIPLIER * (beh.eyeTracking ?? 1)
			});
			// Initialize with the main mascot SVG container (for getBoundingClientRect)
			eyeTracker.initialize(mascotSvg);

			// Set debug mode
			mascotState.setDebug(debug);

			// Check for first visit status on the client *before* reading the state
			mascotState.checkAndSetFirstVisit();

			// Initialize animation state based on the potentially updated first visit status
			const state = $mascotState; // Read the potentially updated state
			if (state.isFirstVisit) {
				mascotState.setAnimationState(ANIMATION_STATES.INITIAL);
				// The Svelte action `initialMascotAnimation` (applied below in the template)
				// will handle applying the 'initial-load-effect' class and the timed blink.
				// It will then dispatch 'initialAnimationComplete'.
			} else {
				mascotState.setAnimationState(ANIMATION_STATES.IDLE);
			}

			// FINAL STEP: Set fullyReady flag after all setup is complete
			// This prevents any reactive cascade during initialization
			// Single requestAnimationFrame ensures one clean render with all resources ready
			readyRafId = requestAnimationFrame(() => {
				fullyReady = true;
				readyRafId = null;
			});

			// Add global event listeners for waking up / resetting inactivity
			document.addEventListener('mousemove', handleUserInteraction, { passive: true });
			document.addEventListener('pointerdown', handleUserInteraction, { passive: true });

			// Return cleanup function
			return () => {
				// Cleanup animations and services
				cleanupAnimations();
				cleanupBlinks();
				if (eyeTracker) {
					eyeTracker.cleanup(); // Cleanup eye tracker
				}
				// Cleanup global event listeners
				document.removeEventListener('mousemove', handleUserInteraction);
				document.removeEventListener('pointerdown', handleUserInteraction);
				// The Svelte action will handle its own timer cleanup via its destroy method.
			};
		}
	});

	function handleInitialAnimationComplete() {
		mascotState.completeFirstVisit();
		mascotState.setAnimationState(ANIMATION_STATES.IDLE);
	}

	// Interaction handlers for inactivity timer and waking up
	function handleUserInteraction() {
		if (!browser) return;
		const currentState = $mascotState.current;
		if (currentState === ANIMATION_STATES.IDLE) {
			mascotState.resetInactivityTimer();
		} else if (currentState === ANIMATION_STATES.ASLEEP) {
			mascotState.wakeUp();
		}
	}
</script>

<button
	bind:this={mascotSvg}
	class="mascot-container theme-{currentTheme} {animationClass}
      {$mascotState.isRecording ? CSS_CLASSES.RECORDING : ''}
      {$mascotState.current === ANIMATION_STATES.EASTER_EGG &&
	$mascotState.specialAnimation === 'spin'
		? CSS_CLASSES.SPIN
		: ''}
      {specialAnimationClass}
      {$mascotState.current === ANIMATION_STATES.INITIAL ? 'initializing' : ''}
      {$mascotState.current === ANIMATION_STATES.ASLEEP ? CSS_CLASSES.ASLEEP : ''}
      {$mascotState.current === ANIMATION_STATES.WAKING_UP ? CSS_CLASSES.WAKING_UP : ''}
      {!interactive ? 'mascot-non-clickable' : ''}"
	style="width: {width}; height: {height}; opacity: {opacity}; transform: scale({scale}); {personalityStyle}"
	on:click={(e) => {
		if (interactive) {
			handleClick(e);
			handleUserInteraction();
		}
	}}
	on:keydown={(e) => {
		if (interactive && (e.key === 'Enter' || e.key === ' ')) {
			e.preventDefault();
			handleClick(e);
		}
	}}
	aria-label={mascotLabel}
	aria-pressed={interactive ? $mascotState.isRecording.toString() : undefined}
	aria-disabled={!interactive}
	tabindex={interactive ? '0' : '-1'}
>
	<span class="mascot-float-stage">
		<svg
			viewBox="0 0 1024 1024"
			overflow="visible"
			xmlns="http://www.w3.org/2000/svg"
			xmlns:xlink="http://www.w3.org/1999/xlink"
			class="mascot-svg theme-{currentTheme} {animationClass}"
			pointer-events="none"
			class:visible={fullyReady}
			class:recording={$mascotState.isRecording}
			class:spin={$mascotState.current === ANIMATION_STATES.EASTER_EGG &&
				$mascotState.specialAnimation === 'spin'}
			class:asleep={$mascotState.current === ANIMATION_STATES.ASLEEP}
			class:waking-up={$mascotState.current === ANIMATION_STATES.WAKING_UP}
			class:debug-animation={debugAnim}
		>
			<!-- Global gradient definitions are now in +layout.svelte -->

			<!-- Wrapper group for wobble and special transforms -->

			<g bind:this={spinPivotElement} class="mascot-spin-pivot">
				<g
					bind:this={wobbleGroupElement}
					class="mascot-wobble-group"
					use:initialMascotAnimation={fullyReady && $mascotState.isFirstVisit
						? { blinkService, leftEye, rightEye, debug, oneTimeOnly: true }
						: undefined}
					on:initialAnimationComplete={handleInitialAnimationComplete}
				>
					<g class="mascot-layer mascot-bg" bind:this={backgroundElement}>
						<use
							xlink:href={mascotPathsUrl}
							href={mascotPathsUrl + '#mascot-background'}
							class="mascot-shape"
							fill="url(#{gradientId})"
						/>
					</g>

					<g class="mascot-layer mascot-outline">
						<use
							xlink:href={mascotPathsUrl}
							href={mascotPathsUrl + '#mascot-body-path'}
							class="mascot-outline-path"
							fill="#1e1714"
							opacity="1"
						/>
					</g>

					<g class="mascot-layer mascot-eyes">
						<use
							bind:this={leftEye}
							xlink:href={mascotPathsUrl}
							href={mascotPathsUrl + '#mascot-eye-left-path'}
							class="mascot-eye mascot-eye-left"
							fill="#1e1714"
						/>
						<use
							bind:this={rightEye}
							xlink:href={mascotPathsUrl}
							href={mascotPathsUrl + '#mascot-eye-right-path'}
							class="mascot-eye mascot-eye-right"
							fill="#1e1714"
						/>
					</g>

					{#if accessoryList.length}
						<!-- "New hat" layer(s) — ride the wobble/float, sit on top. Multiple
						     accessories stack (e.g. sombrero + moustache). The OUTER group is
						     the user's fine-tune (X/Y/Rotate/Size sliders); each INNER group
						     auto-fits its accessory to the silhouette via its anchor kind, so
						     a hat lands on the crown of ANY shape before the user touches a
						     slider. -->
						<g
							class="mascot-layer mascot-accessory"
							transform={`translate(${accessoryX} ${accessoryOffsetY + accessoryY}) translate(512 512) rotate(${accessoryRotate}) scale(${accessoryScale}) translate(-512 -512)`}
						>
							{#each accessoryList as acc}
								<g transform={accessoryFitTransform(resolvedAnchors, acc.anchor)}>{@html acc.svg}</g>
							{/each}
						</g>
					{/if}
				</g>
				<!-- End of mascot-wobble-group -->
			</g>
			<!-- End of mascot-spin-pivot -->
		</svg>
	</span>
</button>

<style>
	.mascot-container {
		position: relative;
		width: 100%;
		height: 100%;
		cursor: pointer;
		background: transparent;
		border: none;
		outline: none;
		-webkit-tap-highlight-color: transparent;
		display: flex;
		justify-content: center;
		align-items: center;
		/* Allow the float/grow/wobble animations to extend past the box without
		   clipping. Art also carries ~10% internal padding for headroom. */
		overflow: visible;
		/* Safari-specific fixes for flashing */
		backface-visibility: hidden;
		-webkit-backface-visibility: hidden;
		-webkit-transform: translateZ(0);
		transform: translateZ(0);
	}

	.mascot-container:focus:not(:focus-visible),
	.mascot-container:active {
		outline: none;
		outline-offset: 0;
		box-shadow: none;
		border: none;
	}

	.mascot-container:focus-visible {
		outline: 3px solid var(--color-purple-deep, #5b3fb0) !important;
		outline-offset: 0.4rem !important;
		border-radius: 999px;
		box-shadow: 0 0 0 0.3rem rgba(255, 254, 247, 0.95) !important;
	}

	.mascot-non-clickable {
		cursor: default;
		pointer-events: none;
	}

	.mascot-float-stage {
		display: flex;
		width: 100%;
		height: 100%;
		align-items: center;
		justify-content: center;
		line-height: 0;
		pointer-events: none;
		transform-origin: center center;
	}

	@keyframes fadeIn {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}

	.mascot-svg {
		width: 100%;
		height: 100%;
		max-width: 100%;
		max-height: 100%;
		opacity: 1; /* Start visible to prevent flashing */
		position: relative;
		z-index: 1;
		/* Safari-specific fixes */
		backface-visibility: hidden;
		-webkit-backface-visibility: hidden;
		-webkit-transform: translateZ(0);
		transform: translateZ(0);
		will-change: transform;
	}

	.mascot-layer {
		transform-origin: center center;
	}

	/* Apply grow animation only on initial load with a separate class */
	:global(.initial-load) .mascot-layer {
		animation: grow-mascot var(--mascot-grow-duration, 2s) cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
	}

	/* Dynamically apply animation durations from config */
	.mascot-svg.theme-peach .mascot-shape {
		animation-duration: var(--mascot-shimmer-duration, 5s), var(--mascot-peach-flow-duration, 9s);
		animation-timing-function:
			var(--mascot-shimmer-ease, ease-in-out),
			var(--mascot-peach-flow-ease, cubic-bezier(0.4, 0, 0.6, 1));
	}

	.mascot-svg.theme-mint .mascot-shape {
		animation-duration: var(--mascot-shimmer-duration, 6s), var(--mascot-mint-flow-duration, 10s);
		animation-timing-function:
			var(--mascot-shimmer-ease, ease-in-out),
			var(--mascot-mint-flow-ease, cubic-bezier(0.4, 0, 0.6, 1));
	}

	.mascot-svg.theme-bubblegum .mascot-shape {
		animation-duration:
			var(--mascot-shimmer-duration, 7s), var(--mascot-bubblegum-flow-duration, 12s);
		animation-timing-function:
			var(--mascot-shimmer-ease, ease-in-out),
			var(--mascot-bubblegum-flow-ease, cubic-bezier(0.4, 0, 0.6, 1));
	}

	.mascot-svg.theme-rainbow .mascot-shape {
		animation-duration: var(--mascot-rainbow-flow-duration, 9s);
		animation-timing-function: var(--mascot-rainbow-flow-ease, cubic-bezier(0.4, 0, 0.6, 1));
	}

	/* Debug mode styles */
	.mascot-svg.debug-animation {
		border: 1px dashed rgba(255, 0, 0, 0.5);
	}

	.mascot-svg.debug-animation .mascot-shape {
		outline: 1px dotted rgba(0, 255, 0, 0.5);
	}

	.mascot-svg.debug-animation .mascot-eye {
		outline: 1px dotted rgba(0, 0, 255, 0.5);
	}

	/* Slow down animations in debug mode for easier inspection */
	.mascot-svg.debug-animation .mascot-shape {
		animation-duration:
			calc(var(--mascot-shimmer-duration, 5s) * 2), calc(var(--mascot-peach-flow-duration, 9s) * 2) !important;
	}

	/* Animation state control */
	.animations-enabled .mascot-svg .mascot-shape {
		animation-play-state: running;
	}

	.animations-paused .mascot-svg .mascot-shape {
		animation-play-state: paused;
	}
</style>
