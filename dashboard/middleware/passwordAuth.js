"use strict";

const crypto = require("crypto");

module.exports = function(config) {
    return function passwordAuth(req, res, next) {
        const protection = config.dashBoard?.passwordProtection || {};
        const enabled = protection.enable === true || Boolean(process.env.DASHBOARD_PASSWORD);
        if (!enabled) {
            return res.status(503).json({
                success: false,
                message: "Dashboard password protection is disabled. Configure DASHBOARD_PASSWORD."
            });
        }

        const expectedPassword = process.env.DASHBOARD_PASSWORD || protection.password || "";
        if (!expectedPassword) {
            if (req.path === "/login" && req.method === "GET") {
                return res.status(503).render("login", {
                    config,
                    error: "Set DASHBOARD_PASSWORD in the hosting environment before using the dashboard."
                });
            }
            return res.status(503).json({
                success: false,
                message: "Dashboard is locked. Set DASHBOARD_PASSWORD in the hosting environment."
            });
        }

        if (req.path === "/login") {
            if (req.method === "GET") return res.render("login", { config });
            if (req.method === "POST") {
                const supplied = Buffer.from(String(req.body?.password || ""));
                const expected = Buffer.from(String(expectedPassword));
                const valid = supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
                if (!valid) return res.status(401).json({ success: false, message: "Invalid password" });

                return req.session.regenerate(err => {
                    if (err) return res.status(500).json({ success: false, message: "Unable to create session" });
                    req.session.authenticated = true;
                    return res.json({ success: true });
                });
            }
        }

        if (req.path === "/logout" && req.method === "POST") {
            return req.session.destroy(err => {
                if (err) return res.status(500).json({ success: false, message: "Unable to end session" });
                res.clearCookie("stbot.sid");
                return res.json({ success: true });
            });
        }

        if (!req.session?.authenticated) {
            if (req.path.startsWith("/api/")) {
                return res.status(401).json({ success: false, message: "Authentication required" });
            }
            return res.redirect("/login");
        }

        return next();
    };
};
