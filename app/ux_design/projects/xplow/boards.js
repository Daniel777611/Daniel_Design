export const boards = [
    {
        title: 'XPLOW cloud operations',
        alt: 'The XPLOW field console over a white clay render of the Fieldwork orchard with a fading green tractor trail.',
        transcript: 'XPLOW is the MUROBOTIX cloud operations interface for managing work across agricultural fields and connected vehicles.',
    },
    {
        title: 'Project brief and operating context',
        alt: 'The XPLOW project brief and its relationship to field operations and the TracTouch in-cab interface.',
        transcript: 'XPLOW brings together field maps, fleet status, and operation reports. The original workflow design connects cloud task preparation to confirmation and execution in TracTouch.',
    },
    {
        title: 'Design overview',
        alt: 'Complete XPLOW field map and operations dashboard displayed side by side.',
        transcript: 'The field map shows where jobs are taking place. The dashboard shows fleet activity, work metrics, and weather.',
    },
    {
        title: 'Information architecture',
        alt: 'A matrix of XPLOW screens beside the original cloud console information architecture.',
        transcript: 'The information architecture connects Map, Tasks, Fleet, and Operation Reports. Reports show work progress and speed. Weather and Statistics provide operating context, while Notifications and User Management support awareness and administration. The original planning also included IoT Devices and Developer branches.',
    },
    {
        title: 'Field overview and selected job',
        alt: 'The XPLOW field map and the job status card opened by selecting Zone 110.',
        transcript: 'Select Zone 110 on the map to see its assigned vehicle, work type, and progress. Keeping adjacent plots in view lets an operator check the job without losing their place on the map.',
    },
    {
        title: 'Fleet and vehicle detail',
        alt: 'The XPLOW fleet list with the EELite T004 card highlighted beside its vehicle detail screen.',
        transcript: 'Select the EELite T004 card to see the machine’s speed, work progress, PTO speed, hitch position, and hydraulic channels. The detail view puts the readings an operator needs to check machine status on one screen.',
    },
    {
        title: 'Field status and task entry',
        alt: 'Two field status cards showing Create Task for unassigned Zone 010 and View More for a completed pruning job in Zone 110.',
        transcript: 'The two zones offer actions appropriate to their status. Zone 010 shows Create Task because no job is assigned. Zone 110 shows the completed job and View More to review its details.',
    },
    {
        title: 'Fleet and operating context',
        alt: 'The XPLOW fleet list and EELite T004 detail, with the precipitation dashboard shown as a separate view.',
        transcript: 'Open EELite T004 from the fleet list to move from fleet status to one machine’s telemetry. The separate dashboard combines usage, weather, and precipitation to provide context for field operations.',
    },
    {
        title: 'Operation reports and monitoring UX flow',
        alt: 'The Progress and Speed tabs for the same completed operation, with a workflow for reviewing both views.',
        transcript: 'Open a completed operation report and check Progress to see which rows were covered. Switch to Speed to identify where the vehicle slowed along those same rows.',
    },
    {
        title: 'From field map to task entry',
        alt: 'The default XPLOW map and the Zone 010 panel with Create Task, above a diagram of the task planning flow.',
        transcript: 'Select unassigned Zone 010 to open its field panel and find Create Task. The planning diagram highlights the map, field selection, and task entry. The later steps cover timing, work type, vehicle settings, and route review.',
    },
    {
        title: 'Route design options',
        alt: 'The Zone 010 field panel with Create Task beside explanations of generated and custom routes, above the assignment planning flow.',
        transcript: 'The Zone 010 panel shows where task planning begins. The route design documents two options. Review a generated route or specify working rows, connections, and pass-through rows. Both options lead to a preview for checking the route and work settings.',
    },
    {
        title: 'Recorded operation outcomes',
        alt: 'Separate Completed and Terminated XPLOW operation reports with an operation review flow.',
        transcript: 'Select a job from the report list and read its recorded status. Compare finished area, duration, and row coverage across the completed and terminated jobs to see how much work each performed.',
    },
    {
        title: 'Work history and performance',
        alt: 'The first entry in the XPLOW report list and its row-level Speed view, with the analytics dashboard shown separately.',
        transcript: 'Select the first row in the report list to open that operation, then choose Speed to locate slower sections of its recorded path. The separate dashboard summarizes activity across the fleet and supports a wider review of operating performance.',
    },
    {
        title: 'Closing board',
        alt: 'The final MUROBOTIX XPLOW case board.',
        transcript: 'End of the XPLOW case study.',
    },
].map((board, index) => ({
    ...board,
    id: `board-${String(index + 1).padStart(2, '0')}`,
    src: `/projects/ux_design/xplow/boards/${String(index + 1).padStart(2, '0')}.webp`,
}));
