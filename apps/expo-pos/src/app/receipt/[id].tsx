import { ReceiptScreen } from '../../demo/checkout';
import { demoScreen } from '../../demo/route';
import { stripeSandboxEnabled } from '../../demo/stripe-sandbox';
import { IdentityScreen } from '../../demo/welcome';

export default stripeSandboxEnabled ? demoScreen(ReceiptScreen) : IdentityScreen;
