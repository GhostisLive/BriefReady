export const sample = 'Hi, we need a new website for our bakery. It should have a menu and a contact page. We want it to look modern and premium. Can we have it ready soon?';
export const fixture = [
  {"key":"website","name":"Bakery website","type":"confirmed","quote":"new website for our bakery","why":"The client explicitly requested a new website for their bakery."},
  {"key":"menu","name":"Menu","type":"confirmed","quote":"a menu","why":"A menu is explicitly requested. Its format and contents still need to be agreed."},
  {"key":"contact","name":"Contact page","type":"confirmed","quote":"a contact page","why":"A contact page is explicitly requested. A contact form or map is not implied."},
  {"key":"deadline","name":"Deadline","type":"unclear","quote":"soon","question":"What is your target launch date?","why":"The word “soon” does not establish a delivery deadline."},
  {"key":"style","name":"Visual style","type":"unclear","quote":"modern and premium","question":"Which websites reflect your preferred style?","why":"“Modern and premium” is subjective and needs concrete visual references."},
  {"key":"budget","name":"Budget","type":"missing","question":"What is the budget range for this project?","why":"The client has not specified the available budget."},
  {"key":"content","name":"Content","type":"missing","question":"Who will provide the menu, photos and website copy?","why":"Content ownership and responsibilities are not stated."},
  {"key":"acceptance","name":"Definition of done","type":"missing","question":"What criteria will you use to approve the finished website?","why":"Acceptance criteria are missing from the original request."}
] as const;