// Arrow Sensors: analytics are disabled. Callers keep working; nothing is sent anywhere.
const NoopAnalytics = {
    event: () => {}
};

export default NoopAnalytics;
