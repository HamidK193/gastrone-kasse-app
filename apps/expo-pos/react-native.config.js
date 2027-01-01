// Der Zahlungsbaustein ist nur für das iPhone. Android bleibt, wie es ist.
module.exports = { dependencies: { '@stripe/stripe-terminal-react-native': { platforms: { android: null } } } };
