export const boards = [
    {
        title: 'XPLOW cloud operations',
        alt: 'The XPLOW field console showing a green selected parcel and its job status, over a white clay render of the Fieldwork orchard.',
        transcript: 'XPLOW is the MUROBOTIX cloud operations interface for managing work across fields and connected vehicles. The cover shows how a green parcel highlight connects the selected field to its job details.',
    },
    {
        title: 'Project brief and operating context',
        alt: 'The XPLOW project brief and its relationship to field operations and the TracTouch in-cab interface.',
        transcript: 'XPLOW brings together field maps, fleet status, and operation reports. The original workflow design connects cloud task preparation to confirmation and execution in TracTouch.',
    },
    {
        title: 'Design overview',
        alt: 'The complete XPLOW field map alongside an enlarged color legend for work status.',
        transcript: 'The field map shows the plot layout. The legend identifies In Progress, Completed, Terminated, and Warning so operators can interpret each status in the field view.',
    },
    {
        title: 'Information architecture',
        alt: 'The original XPLOW information architecture diagram beside the app’s navigation rail.',
        transcript: 'The navigation rail provides access to the map, fleet, people, reports, statistics, and settings. The original architecture diagram shows how field tasks relate to fleet, reporting, and administration.',
    },
    {
        title: 'Field overview and selected job',
        alt: 'A zoomed XPLOW map with Zone 110 highlighted in green and its status panel enlarged separately.',
        transcript: 'The green selection locates Zone 110 and pairs it with the status panel. Operators can read the assigned vehicle, work type, progress, and completion status while staying oriented on the map.',
    },
    {
        title: 'Fleet and vehicle detail',
        alt: 'The XPLOW fleet list beside the isolated telemetry card from EELite T004 detail.',
        transcript: 'Open EELite T004 from the fleet list to check its speed, work progress, PTO speed, hitch position, and hydraulic channels in one telemetry card.',
    },
    {
        title: 'From field status to work report',
        alt: 'Completed Zone 110 highlighted on the field map beside its operation summary, opened via View More.',
        transcript: 'Select View More in the completed Zone 110 field panel. The operation summary puts the work type, finished area, duration, and recorded status together for review.',
    },
    {
        title: 'Weather and operating context',
        alt: 'The XPLOW statistics dashboard on Temperature beside the isolated Average Precipitation chart.',
        transcript: 'Select Precipitation to switch the weather chart from temperature to average rainfall. Operators can review rainfall patterns while keeping the forecast and fleet activity in view.',
    },
    {
        title: 'Review row coverage',
        alt: 'A completed XPLOW operation report with its Progress card enlarged to show individual rows.',
        transcript: 'Select Progress in the operation report to see work row by row. The coverage and row totals help an operator see how much of the field was worked.',
    },
    {
        title: 'From field map to task entry',
        alt: 'A zoomed XPLOW map with unassigned Zone 010 highlighted in green beside its enlarged Create Task panel.',
        transcript: 'Select Zone 010 to see that it has no assigned vehicle or work. Create Task provides a starting point for planning work on that parcel.',
    },
    {
        title: 'Route design options',
        alt: 'Selected Zone 010 in XPLOW alongside a separate explanation of the original route design options.',
        transcript: 'The field panel shows the task entry point. The original route design describes a generated route and a custom route where operators specify working rows, connections, and pass-through rows. Both paths lead to route and settings review.',
    },
    {
        title: 'Recorded operation outcomes',
        alt: 'A full Completed report beside the summary card from a separate Terminated operation.',
        transcript: 'The two operations have separate records. Compare their status, finished area, and duration to understand how much work each job covered.',
    },
    {
        title: 'Work history and performance',
        alt: 'The XPLOW operation report list beside the isolated row-level Speed chart for its first entry.',
        transcript: 'Open the first report in the list and select Speed. The recorded path uses color to show changes in speed, helping an operator locate slower sections within that operation.',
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
