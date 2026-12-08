export const boards = [
    {
        title: 'XPLOW cloud operations',
        alt: 'XPLOW case cover featuring the MUROBOTIX cloud operations console.',
        transcript: 'XPLOW is the MUROBOTIX cloud operations interface for managing work across agricultural fields and connected vehicles.',
    },
    {
        title: 'Project brief and operating context',
        alt: 'The XPLOW project brief and its relationship to field operations and the TracTouch in-cab interface.',
        transcript: 'XPLOW lets an operator prepare a field task, select a connected vehicle, configure how it will work, and review the resulting operation. TracTouch receives the assigned task for confirmation and execution on the vehicle.',
    },
    {
        title: 'Design overview',
        alt: 'Original XPLOW screens demonstrating the field map and fleet, report, and analytics views.',
        transcript: 'The field map provides the geographic context for work. Fleet detail identifies the connected equipment, and operation reports and statistics let the operator review completed work.',
    },
    {
        title: 'Information architecture',
        alt: 'A matrix of XPLOW screens beside the original cloud console information architecture.',
        transcript: 'The Map identifies plots and provides context for Tasks. The task workflow links the selected plot to a vehicle from Fleet, working parameters, and route configuration. Operation Reports contain work path and speed views. Weather and Statistics provide operating context, while Notifications and User Management support awareness and administration. IoT Devices and Developer were also branches in the original planning scope.',
    },
    {
        title: 'Field monitoring and task definition',
        alt: 'XPLOW field overview and the selected plot with its task details open.',
        transcript: 'Start from the field map, open the relevant plot, then set the task time and type. Plot context and task status stay visible while an operator reviews the work.',
    },
    {
        title: 'Fleet and vehicle detail',
        alt: 'The XPLOW fleet list with status and battery indicators, alongside the EELite T004 vehicle detail.',
        transcript: 'Review connected tractors, their battery readings, and work states. Open a vehicle to see its telemetry and equipment information.',
    },
    {
        title: 'Working overview and task entry',
        alt: 'The field map and its selected-field overlay with a Create Task action.',
        transcript: 'Task creation starts with a selected plot. XPLOW carries that field context into the dispatch workflow.',
    },
    {
        title: 'Dispatch settings',
        alt: 'XPLOW task scheduling, connected fleet, vehicle selection, and operation parameters.',
        transcript: 'Choose a date and job type, select a connected and available tractor, and set the PTO, hydraulic settings, and maximum work speed.',
    },
    {
        title: 'Operation reports and monitoring UX flow',
        alt: 'The completed work path and speed view above a five-step monitoring and review flow.',
        transcript: 'Choose a plot, review task status, open its operation report, inspect the recorded work path, and check operating speed along the route.',
    },
    {
        title: 'Human–computer interaction flow: prepare a task',
        alt: 'Decision flow from choosing a plot, time, and work type to assigning a connected vehicle and configuring its work parameters.',
        transcript: 'The operator chooses a plot, time, and work type. The vehicle must be connected and unoccupied. The operator then enters PTO, hydraulic parameters, and maximum speed before choosing a route.',
    },
    {
        title: 'Human–computer interaction flow: configure the route',
        alt: 'Branching flow for a generated route versus custom working rows, connections, and pass-through rows.',
        transcript: 'If the operator uses a generated route, XPLOW presents the result for review. The custom route path lets the operator select working rows and specify connections and pass-through rows. Both branches lead to a route and parameter preview.',
    },
    {
        title: 'Human–computer interaction flow: approve dispatch',
        alt: 'The route preview and approval flow with success and failure branches at system validation.',
        transcript: 'The operator inspects the route and operating parameters, then approves dispatch. XPLOW validates the request and displays success or failure. A successful dispatch makes the assignment available in TracTouch AFS.',
    },
    {
        title: 'Human–computer interaction flow: confirm work in TracTouch',
        alt: 'The cloud assignment reaches the TracTouch AFS pending work view before confirmation, execution, monitoring, and reporting.',
        transcript: 'The assignment appears in the vehicle’s TracTouch AFS pending-task or incomplete-job view. The operator validates and confirms it in the cab and starts work. XPLOW can then monitor the work and show its recorded path and speed in the operation report.',
    },
    {
        title: 'Closing board',
        alt: 'The final MUROBOTIX XPLOW case board.',
        transcript: 'End of the XPLOW case study.',
    },
].map((board, index) => ({
    ...board,
    src: `/projects/ux_design/xplow/boards/${String(index + 1).padStart(2, '0')}.webp`,
}));
