// @ts-check
import { readConfig, startCartShim } from './cart-shim.js';
import { handleForms, handleSignOut } from './notes.js';

/**
 * The demo build loads this module in every page's <head>, before the theme's scripts, so the bag is in
 * place before they run. It is never part of the theme: nothing in assets/, layout/ or sections/ loads it.
 */

const config = readConfig(document);
startCartShim(window, config);
handleForms(document);
handleSignOut(document);
