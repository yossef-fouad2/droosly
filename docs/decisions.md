## phase-0 decision
 had to generalize the validator so it can validate diffrent types of request 

 made the connection safety to the db so it retry on fails and the app wont if it doesnt 
 

 ## update coursee
 the update course get the course first with getCourseById function  to check if it exist then run the condition to check if the user of matches the id of the instructor of the course so it manages permisson to avoid ppl passing the id of courses and edit it