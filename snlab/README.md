# SNLab

Simulated ServiceNow workspace for the fictional Cloud Dimensions enterprise. Incident triage, ACL impersonation, vulnerability response, and a machine-identity audit. Lab state stays in the browser.

A Personal Developer Instance hibernates after inactivity. This lab is the public click-through. It is not a live ServiceNow instance and not an official ServiceNow product.

## Run

From the portfolio folder:

```bash
python -m http.server 8088 --bind 127.0.0.1
```

Open [http://127.0.0.1:8088/snlab/](http://127.0.0.1:8088/snlab/). Use **Reset lab** to restore the four scenarios.

## Scenarios

- **ITSM** — INC0010412, P2 VPN/MFA outage. Assign Tier 2 Identity & Access, link PRB0040019, resolve with notes.
- **SNAF** — Impersonate `itil_user` and `sn_si.analyst`. Restrict `sn_si_incident` read to `sn_si.analyst`.
- **SecOps** — VUL0008812, critical IAVA on classified enclave Windows Servers. Group the CIs and open Standard Change CHG0030115.
- **Platform Security** — `svc_tenable_sync`. Least privilege, token rotation, Log Export Service telemetry.
