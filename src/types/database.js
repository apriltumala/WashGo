export const ITEM_STATUS_FLOW = [
    'Pending',
    'Received',
    'Processing',
    'Ready for Pickup',
    'Picked Up',
];
export const NEXT_ITEM_STATUS = {
    Pending: 'Received',
    Received: 'Processing',
    Processing: 'Ready for Pickup',
    'Ready for Pickup': 'Picked Up',
};
export const ITEM_NEXT_ACTION_LABELS = {
    Pending: 'Mark Received',
    Received: 'Start Processing',
    Processing: 'Mark Ready for Pickup',
    'Ready for Pickup': 'Mark Picked Up',
};
export const DERIVED_ORDER_STATUSES = [
    'Pending',
    'In Progress',
    'Partially Picked Up',
    'Completed',
    'Cancelled',
];
export const PAYMENT_METHODS = [
    'Cash at Store',
    'GCash',
];
export const ORDER_FLOW = [
    'Pending',
    'Washing',
    'Drying',
    'Ready',
    'Completed',
];
export const NEXT_STAFF_STATUS = {
    Pending: 'Washing',
    Washing: 'Drying',
    Drying: 'Ready',
    Ready: 'Completed',
};
