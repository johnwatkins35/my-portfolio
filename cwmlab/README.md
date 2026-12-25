# CWMLab

Simulated collaborative work board for the fictional Cloud Dimensions enterprise. Shared space, List / Kanban / Gantt, space access, a close automation, a Doc with a live task mention, connected incidents, and a planning item. Lab state stays in the browser.

A Personal Developer Instance hibernates after inactivity. This lab is the public click-through. It is not a live ServiceNow instance and not an official ServiceNow product. Original practice scenario.

## Run

From the portfolio folder:

```bash
python -m http.server 8088 --bind 127.0.0.1
```

Open [http://127.0.0.1:8088/cwmlab/](http://127.0.0.1:8088/cwmlab/). Use **Reset lab** to restore the starting records.

## Scenarios

- **Board** — Open Enrollment work. Use List, Kanban, and Gantt. Move one task to In Progress or Closed Complete.
- **Access** — Nina Calder is assigned Train Juneau night shift and has no space access. Grant her Editor from Share.
- **Automation and Doc** — Close Draft field-office enrollment script. Confirm the owner notice. Mention a live board task in Enrollment notes.
- **Connected work and planning** — Pull the three Identity incidents onto the board, update one from the side panel, link the board to Field identity 2027, and open the planning item.
