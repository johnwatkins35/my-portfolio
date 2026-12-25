export const KEY = "cwmlab-cloud-dimensions-v1";

export const RANGE_START = "2026-12-08";
export const RANGE_END = "2027-01-18";

export const USERS = [
  { id: "admin", name: "Lab operator", title: "Cloud Dimensions fulfiller", cwm: true },
  { id: "elena.voss", name: "Elena Voss", title: "Identity lead", cwm: true },
  { id: "marcus.pell", name: "Marcus Pell", title: "Identity engineer", cwm: true },
  { id: "nina.calder", name: "Nina Calder", title: "Field trainer", cwm: true },
  { id: "chris.adeyemi", name: "Chris Adeyemi", title: "Portfolio manager", cwm: true },
];

export const STATES = ["Open", "In Progress", "Closed Complete"];
export const SPACE_ROLES = ["Owner", "Editor", "Viewer"];
export const PLAN_NAME = "Field identity 2027";

export function userById(id) {
  return USERS.find((u) => u.id === id);
}

export function seedState() {
  return {
    impersonateId: "admin",
    boardView: "list",
    selectedTaskId: "",
    space: {
      name: "Field office MFA enrollment",
      description:
        "Identity, field training, and portfolio tracking for the 30-day MFA enrollment push at Cloud Dimensions field offices.",
    },
    members: [
      { userId: "elena.voss", role: "Owner" },
      { userId: "marcus.pell", role: "Editor" },
    ],
    tasks: [
      {
        id: "TSK0101",
        type: "Task",
        short: "Confirm IdP enrollment groups",
        assignedTo: "elena.voss",
        state: "Closed Complete",
        start: "2026-12-08",
        end: "2026-12-12",
        team: "Identity",
        source: "board",
      },
      {
        id: "TSK0102",
        type: "Task",
        short: "Draft field-office enrollment script",
        assignedTo: "marcus.pell",
        state: "Open",
        start: "2026-12-15",
        end: "2026-12-22",
        team: "Identity",
        source: "board",
      },
      {
        id: "TSK0103",
        type: "Task",
        short: "Stage badge-plus-phone kits for Kodiak",
        assignedTo: "marcus.pell",
        state: "In Progress",
        start: "2026-12-18",
        end: "2027-01-06",
        team: "Identity",
        source: "board",
      },
      {
        id: "TSK0104",
        type: "Task",
        short: "Train Juneau night shift",
        assignedTo: "nina.calder",
        state: "Open",
        start: "2027-01-05",
        end: "2027-01-09",
        team: "Field training",
        source: "board",
      },
      {
        id: "TSK0105",
        type: "Task",
        short: "Publish enrollment FAQ",
        assignedTo: "elena.voss",
        state: "Open",
        start: "2026-12-20",
        end: "2027-01-03",
        team: "Identity",
        source: "board",
      },
      {
        id: "TSK0106",
        type: "Task",
        short: "Verify MFA on shared kiosk accounts",
        assignedTo: "marcus.pell",
        state: "Open",
        start: "2027-01-08",
        end: "2027-01-14",
        team: "Identity",
        source: "board",
      },
    ],
    incidents: [
      {
        id: "INC0010520",
        short: "MFA prompt loop on kiosk-kodiak-02",
        state: "New",
        assignedTo: "marcus.pell",
        assignmentGroup: "Tier 2 Identity & Access",
        start: "2026-12-21",
        end: "2026-12-23",
        priority: "2 - High",
      },
      {
        id: "INC0010511",
        short: "Enrollment SMS delayed for field users",
        state: "In Progress",
        assignedTo: "elena.voss",
        assignmentGroup: "Tier 2 Identity & Access",
        start: "2026-12-19",
        end: "2026-12-24",
        priority: "3 - Moderate",
      },
      {
        id: "INC0010494",
        short: "Enrollment desk mailbox missing replies",
        state: "New",
        assignedTo: "marcus.pell",
        assignmentGroup: "Service Desk",
        start: "2026-12-18",
        end: "2026-12-22",
        priority: "3 - Moderate",
      },
    ],
    connectedIds: [],
    notifications: [],
    doc: {
      name: "Enrollment notes",
      page: "Field office brief",
      body: "Kodiak and Juneau enroll the week of 5 January. Night-shift training stays on the board until Nina can open the space.",
      mentions: [],
    },
    board: {
      name: "Enrollment work",
      department: "Identity & Access",
      goal: "Field offices complete MFA enrollment",
      portfolio: "",
    },
    flags: {
      sawList: false,
      sawKanban: false,
      sawGantt: false,
      movedTask: false,
      grantedNina: false,
      closedScript: false,
      sawCloseNotice: false,
      mentionedTask: false,
      connectedIncidents: false,
      updatedConnected: false,
      linkedPlan: false,
      openedPlan: false,
    },
    grades: {
      board: null,
      access: null,
      collab: null,
      plan: null,
    },
  };
}

export const SCENARIOS = [
  {
    id: "board",
    module: "Board",
    title: "List, Kanban, and Gantt",
    record: "Enrollment work",
    href: "#/board",
    task: "Open the shared board. Use List, Kanban, and Gantt. Move one task to In Progress or Closed Complete.",
  },
  {
    id: "access",
    module: "Access",
    title: "Lock on an assignee",
    record: "TSK0104",
    href: "#/board",
    task: "Train Juneau night shift is assigned to Nina Calder. She has no space access. Open Share and grant her Editor.",
  },
  {
    id: "collab",
    module: "Automation · Doc",
    title: "Close notice and live mention",
    record: "TSK0102",
    href: "#/doc",
    task: "Close Draft field-office enrollment script and confirm the owner notice. Mention a live board task in Enrollment notes.",
  },
  {
    id: "plan",
    module: "Connected work · Planning",
    title: "Incidents and a planning item",
    record: PLAN_NAME,
    href: "#/planning",
    task: "Connect the three Identity incidents, update one from the board, link Enrollment work to Field identity 2027, and open the planning item.",
  },
];
