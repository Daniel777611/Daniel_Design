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
        alt: 'Complete XPLOW field map and operations dashboard displayed side by side.',
        transcript: 'The field map shows where jobs are taking place. The dashboard shows fleet activity, work metrics, and weather.',
    },
    {
        title: 'Information architecture',
        alt: 'The XPLOW field map alongside a diagram of the cloud console information architecture.',
        transcript: 'The map is the starting point for finding plots. The architecture diagram shows how field tasks connect to the fleet, operation reports, weather, statistics, and administration.',
    },
    {
        title: 'Field overview and selected job',
        alt: 'The XPLOW map overview beside a closer map view with Zone 110 highlighted in green and its completed job details open.',
        transcript: 'The sequence moves from the field overview to a closer view of Zone 110. Its green selection identifies the parcel described by the card, which shows the assigned vehicle, work type, and completed job status.',
    },
    {
        title: 'Fleet and vehicle detail',
        alt: 'The XPLOW fleet list with the EELite T004 card highlighted beside its vehicle detail screen.',
        transcript: 'Select the EELite T004 card to see the machine’s speed, work progress, PTO speed, hitch position, and hydraulic channels. The detail view puts the readings an operator needs to check machine status on one screen.',
    },
    {
        title: 'Field status and task entry',
        alt: 'Two closer XPLOW map views with green selections matching their panels, unassigned Zone 010 and completed Zone 110.',
        transcript: 'Each green selection identifies the parcel in its adjacent panel. Unassigned Zone 010 offers Create Task. Zone 110 shows the completed pruning job and offers View More to review it.',
    },
    {
        title: 'Weather and operating context',
        alt: 'The XPLOW statistics dashboard showing AFS Area and Temperature, then AFS Duration and Precipitation.',
        transcript: 'Select Duration and Precipitation to compare operating time with rainfall. The statistics dashboard keeps fleet activity and the forecast in view while you plan work.',
    },
    {
        title: 'Operation reports and monitoring UX flow',
        alt: 'The Progress and Speed tabs for the same completed operation, with a workflow for reviewing both views.',
        transcript: 'Open a completed operation report and check Progress to see which rows were covered. Switch to Speed to identify where the vehicle slowed along those same rows.',
    },
    {
        title: 'From field map to task entry',
        alt: 'The XPLOW map overview and a closer view with unassigned Zone 010 highlighted in green, its Create Task panel open, and a task planning diagram below.',
        transcript: 'The map sequence shows a closer view of unassigned Zone 010, highlighted in green to match its Create Task panel. The planning diagram follows field selection and task entry with timing, work type, vehicle settings, and route review.',
    },
    {
        title: 'Route design options',
        alt: 'Unassigned Zone 010 highlighted in green beside its Create Task panel and a diagram of generated and custom route options.',
        transcript: 'The green selection identifies unassigned Zone 010, where the field panel offers Create Task. The planning diagram documents a generated route and a custom route with working rows, connections, and pass-through rows. Both lead to a preview of the route and working settings.',
    },
    {
        title: 'Recorded operation outcomes',
        alt: 'Separate Completed and Terminated XPLOW operation reports with an operation review flow.',
        transcript: 'Select a job from the report list and read its recorded status. Compare finished area, duration, and row coverage across the completed and terminated jobs to see how much work each performed.',
    },
    {
        title: 'Work history and performance',
        alt: 'The XPLOW operation report list beside the row-level Speed view for the first listed job.',
        transcript: 'Open the first report and select Speed. The color-coded path helps an operator locate slower sections within the same operation.',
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
