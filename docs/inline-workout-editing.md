# Editing a workout set on iPhone

Each reps or weight input identifies its exercise and set when it receives focus. The workout screen holds one temporary editing target, separate from the timer's selected set. Only that row renders controls, directly below its inputs. There is no toolbar above the list. Editing state is never serialized.

The previous design kept the buttons at the top even as the label changed to a different exercise. Scrolling back to the buttons could leave the field offscreen. Recovering focus with a plain `focus()` could then scroll back to the field. The screenshots establish the misplaced controls. They cannot establish the exact sequence of native keyboard events.

## Interaction

- The four quarter- and half-kilogram controls appear for weight. Reps shows navigation only. Previous and Next follow visible inputs inside this exercise, with Done at the last weight. Enter follows the same order.
- Touchstart cancels default button focus and applies one change immediately through the existing integer-gram update. Touchend suppresses native activation without applying a second change. Mouse and keyboard activation remain supported.
- An adjustment leaves a focused input alone. During the existing brief keyboard dismissal delay, recovery uses `focus({ preventScroll: true })`. Once dismissal has settled, the same row can still be adjusted without requesting keyboard focus. Explicit in-app Done and clicks elsewhere in the workout clear the controls.
- The row scrolls with the exercise. CSS scroll margins allow room for the controls during native focus scrolling. If the layout viewport itself shrinks and clips the focused row, scroll just enough to expose the controls. Visual viewport panning and repeated resize events with unchanged layout height do not trigger this correction. The timer starts in reserved header space and keeps any saved drag position.

## Verification

Run the production build and the Playwright suites for iPhone controls, decimal weights, set navigation, compact logging and mobile reliability. The tests cover repeated taps, early blur, adjustments after dismissal, switching exercises, set navigation, timer state, reordering and reload.

These Chromium captures use test workouts and simulated screen sizes.

- [Second exercise after two +0.25 kg taps](screenshots/inline-editing/second-exercise.png)
- [402 × 874 workout](screenshots/inline-editing/iphone-402x874.png)
- [402 × 540 reduced viewport](screenshots/inline-editing/available-area-402x540.png)

### Physical acceptance before merge

In the installed Safari Home Screen PWA on iPhone 17 Pro, open two exercises while resting. Edit the second exercise at 30 kg and tap +0.25 twice. Check for 30.5 kg, continuous keyboard focus, a steady screen and an unchanged first exercise. Try both decreases, Next and Previous across sets. Dismiss the native keyboard and try a further adjustment. Confirm the keyboard stays closed, the timer continues and values survive reopening. Browser simulation cannot establish native iOS keyboard behavior.
