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
        alt: 'Complete XPLOW field map and operations dashboard displayed side by side.',
        transcript: 'The field map shows where jobs are taking place. The dashboard shows fleet activity, work metrics, and weather.',
    },
    {
        title: 'Information architecture',
        alt: 'A matrix of XPLOW screens beside the original cloud console information architecture.',
        transcript: 'The Map identifies plots and provides context for Tasks. The task workflow links the selected plot to a vehicle from Fleet, working parameters, and route configuration. Operation Reports contain work path and speed views. Weather and Statistics provide operating context, while Notifications and User Management support awareness and administration. IoT Devices and Developer were also branches in the original planning scope.',
    },
    {
        title: 'Field overview and selected job',
        alt: 'The complete XPLOW field map alongside the same map with the selected plot details open.',
        transcript: 'Choose a plot to view its assigned vehicle, job type, and progress while keeping the surrounding fields visible.',
    },
    {
        title: 'Fleet and vehicle detail',
        alt: 'The full XPLOW fleet list alongside the full EELite T004 vehicle detail.',
        transcript: 'Check tractor availability and battery across the fleet. Open EELite T004 to see its speed, job progress, PTO speed, and lift position.',
    },
    {
        title: 'Working overview and task entry',
        alt: 'A field with no assigned task and the original XD dispatch prototype with a plot selected.',
        transcript: 'Create Task starts an assignment from an unassigned field. The selected plot carries through as the location of the job.',
    },
    {
        title: 'Dispatch settings',
        alt: 'Original XPLOW prototype screens for scheduling a task, selecting a tractor, and setting work parameters.',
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
    id: `board-${String(index + 1).padStart(2, '0')}`,
    src: `/projects/ux_design/xplow/boards/${String(index + 1).padStart(2, '0')}.webp`,
}));
