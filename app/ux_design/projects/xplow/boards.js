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
        alt: 'The complete XPLOW field map alongside the same map with the selected plot details open.',
        transcript: 'Choose a plot to view its assigned vehicle, job type, and progress while keeping the surrounding fields visible.',
    },
    {
        title: 'Fleet and vehicle detail',
        alt: 'The full XPLOW fleet list alongside the full EELite T004 vehicle detail.',
        transcript: 'The fleet list shows vehicle status and battery levels where available. EELite T004 detail shows speed, work progress, PTO speed, hitch position, and hydraulic channels.',
    },
    {
        title: 'Field status and task entry',
        alt: 'An unassigned plot with Create Task beside a plot with a completed pruning job.',
        transcript: 'The unassigned plot shows Create Task. The completed plot shows the assigned vehicle, work type, progress, and duration, with View More to review the job.',
    },
    {
        title: 'Fleet and operating context',
        alt: 'The XPLOW fleet list, EELite T004 vehicle detail, and precipitation dashboard.',
        transcript: 'The fleet list provides a view across vehicles. EELite T004 detail shows individual vehicle telemetry. The dashboard places fleet activity alongside AFS usage statistics, weather, and precipitation.',
    },
    {
        title: 'Operation reports and monitoring UX flow',
        alt: 'The completed work path and speed view above a five-step monitoring and review flow.',
        transcript: 'Choose a plot, review task status, open its operation report, inspect the recorded work path, and check operating speed along the route.',
    },
    {
        title: 'From field map to task entry',
        alt: 'The default XPLOW map and an unassigned plot with Create Task above the original task setup diagram.',
        transcript: 'Select an unassigned field on the map to find Create Task. The original task setup diagram describes choosing a time and work type, checking that a vehicle is connected and unoccupied, and setting PTO, hydraulics, and maximum work speed.',
    },
    {
        title: 'Route design options',
        alt: 'An unassigned field in XPLOW alongside the original route design diagram with generated and custom options.',
        transcript: 'The final field map provides the context for the original route design. The diagram branches between a generated route and a custom route with working rows, connections, and pass-through rows. Both lead to a preview of the route and working parameters.',
    },
    {
        title: 'Recorded operation outcomes',
        alt: 'Completed and Terminated XPLOW operation reports above the original dispatch validation diagram.',
        transcript: 'The final reports show completed and terminated operations, including work type, finished area, duration, and row progress. The original dispatch validation diagram separately describes route review, approval, and the possible validation outcomes.',
    },
    {
        title: 'Work history and performance',
        alt: 'The XPLOW report list, recorded speed map, and analytics dashboard above the original AFS handoff diagram.',
        transcript: 'The report list shows past operations. Open a report to examine recorded speeds by row, and use the dashboard to review aggregate work and fleet metrics. The original AFS handoff diagram describes how a cloud assignment reaches TracTouch for confirmation and execution.',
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
