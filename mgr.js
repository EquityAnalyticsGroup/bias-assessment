define(['managerAPI',
		'https://cdn.jsdelivr.net/gh/minnojs/minno-datapipe@1.*/datapipe.min.js'], function(Manager){


	//You can use the commented-out code to get parameters from the URL.
	//const queryString = window.location.search;
    //const urlParams = new URLSearchParams(queryString);
    //const pt = urlParams.get('pt');

	var API    = new Manager();
	//const subid = Date.now().toString(16)+Math.floor(Math.random()*10000).toString(16);
	const experimentID = 'JkXBtqvYTOLr';
	init_data_pipe(API, experimentID, 'csv');
	const APIglobal = API.getGlobal();
	const dataLogger = API.script.settings.logger;
	const sendTaskData = dataLogger.send;

	function findLoggedValue(logs, field) {
		function unwrap(value) {
			if (value === null || typeof value !== 'object') return value;
			for (const key of ['response', 'value', 'answer']) {
				if (Object.prototype.hasOwnProperty.call(value, key)) {
					return unwrap(value[key]);
				}
			}
			return undefined;
		}

		function find(value, visited) {
			if (!value || typeof value !== 'object' || visited.has(value)) return undefined;
			visited.add(value);

			if (Object.prototype.hasOwnProperty.call(value, field)) {
				const result = unwrap(value[field]);
				if (result !== undefined) return result;
			}

			if (value.name === field || value.alias === field || value.question === field) {
				for (const key of ['response', 'value', 'answer']) {
					if (Object.prototype.hasOwnProperty.call(value, key)) {
						const result = unwrap(value[key]);
						if (result !== undefined) return result;
					}
				}
			}

			for (const key of Object.keys(value)) {
				const result = find(value[key], visited);
				if (result !== undefined) return result;
			}
			return undefined;
		}

		for (let i = logs.length - 1; i >= 0; i--) {
			const result = find(logs[i], new WeakSet());
			if (result !== undefined) return result;
		}
		return '';
	}

	function csvCell(value) {
		const text = value === undefined || value === null ? '' : String(value);
		return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
	}

	dataLogger.send = function(logName, serialized, settings, ctx) {
		const normalizedName = String(logName).toLowerCase();
		if (normalizedName.includes('raceiat')) {
			APIglobal.summaryRaceIat = {
				d: findLoggedValue(serialized || [], 'd'),
				elapsedMs: typeof APIglobal.raceIatStartedAt === 'number'
					? Date.now() - APIglobal.raceIatStartedAt
					: ''
			};
		} else if (normalizedName.includes('explicits')) {
			APIglobal.summaryExplicits = {
				Twhite_0to10: findLoggedValue(serialized || [], 'Twhite_0to10'),
				Tblack_0to10: findLoggedValue(serialized || [], 'Tblack_0to10'),
				attributes7: findLoggedValue(serialized || [], 'attributes7')
			};
		}

		const taskUpload = sendTaskData.call(this, logName, serialized, settings, ctx);
		const summaryReady = APIglobal.summaryRaceIat && APIglobal.summaryExplicits;
		if (!summaryReady || APIglobal.summaryUploadStarted) return taskUpload;

		APIglobal.summaryUploadStarted = true;
		APIglobal.sent = false;
		const summary = [
			['sessionID', 'd', 'raceiatElapsedMs', 'Twhite_0to10', 'Tblack_0to10', 'attributes7'],
			[
				APIglobal.sessionId,
				APIglobal.summaryRaceIat.d,
				APIglobal.summaryRaceIat.elapsedMs,
				APIglobal.summaryExplicits.Twhite_0to10,
				APIglobal.summaryExplicits.Tblack_0to10,
				APIglobal.summaryExplicits.attributes7
			]
		].map(row => row.map(csvCell).join(',')).join('\n');

		const summaryUpload = fetch('https://pipe.jspsych.org/api/data/', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Accept: '*/*'
			},
			body: JSON.stringify({
				experimentID: experimentID,
				filename: APIglobal.sessionId + 'summary.csv',
				data: summary
			})
		}).then(response => {
			if (!response.ok) throw new Error('Summary upload failed with status ' + response.status);
		});

		let summarySettled = false;
		const taskUploadGate = Promise.resolve(taskUpload).then(result => {
			if (!summarySettled) APIglobal.sent = false;
			return result;
		});
		return Promise.all([taskUploadGate, summaryUpload.then(result => {
			summarySettled = true;
			return result;
		})]).then(results => {
			APIglobal.sent = true;
			return results[0];
		});
	};

    API.setName('mgr');
    API.addSettings('skip',true);

    //Randomly select which of two sets of category labels to use.
    let raceSet = API.shuffle(['a','b'])[0];
    let blackLabels = [];
    let whiteLabels = [];

    if (raceSet == 'a') {
        blackLabels.push('African Americans');
        whiteLabels.push('European Americans');
    } else {
        blackLabels.push('Black people');
        whiteLabels.push('White people');
    }

    API.addGlobal({
        raceiat:{},
        //YBYB: change when copying back to the correct folder
        baseURL: './images/',
        raceSet:raceSet,
        blackLabels:blackLabels,
        whiteLabels:whiteLabels,
        //Select randomly what attribute words to see. 
        //Based on Axt, Feng, & Bar-Anan (2021).
        posWords : API.shuffle([
            'Love', 'Cheer', 'Friend', 'Pleasure',
            'Adore', 'Cheerful', 'Friendship', 'Joyful', 
            'Smiling','Cherish', 'Excellent', 'Glad', 
            'Joyous', 'Spectacular', 'Appealing', 'Delight', 
            'Excitement', 'Laughing', 'Attractive','Delightful', 
            'Fabulous', 'Glorious', 'Pleasing', 'Beautiful', 
            'Fantastic', 'Happy', 'Lovely', 'Terrific', 
            'Celebrate', 'Enjoy', 'Magnificent', 'Triumph'
        ]), 
        negWords : API.shuffle([
            'Abuse', 'Grief', 'Poison', 'Sadness', 
            'Pain', 'Despise', 'Failure', 'Nasty', 
            'Angry', 'Detest', 'Horrible', 'Negative', 
            'Ugly', 'Dirty', 'Gross', 'Evil', 
            'Rotten','Annoy', 'Disaster', 'Horrific',  
            'Scorn', 'Awful', 'Disgust', 'Hate', 
            'Humiliate', 'Selfish', 'Tragic', 'Bothersome', 
            'Hatred', 'Hurtful', 'Sickening', 'Yucky'
        ])
    });

    API.addTasksSet({
        instructions: [{
            type: 'message',
            buttonText: 'Continue'
        }],

        intro: [{
            inherit: 'instructions',
            name: 'intro',
            templateUrl: 'intro.jst',
            title: 'Intro',
            header: 'Welcome'
        }],

        raceiat_instructions: [{
            inherit: 'instructions',
            name: 'raceiat_instructions',
            templateUrl: 'raceiat_instructions.jst',
            title: 'IAT Instructions',
            header: 'Implicit Association Test'
        }],

        explicits: [{
            type: 'quest',
            name: 'explicits',
            scriptUrl: 'explicits.js'
        }],

        raceiat: [{
            type: 'time',
            name: 'raceiat',
            scriptUrl: 'raceiat.js'
        }],

        lastpage: [{
            type: 'message',
            name: 'lastpage',
            templateUrl: 'lastpage.jst',
            title: 'End',
            //Uncomment the following if you want to end the study here.
            //last:true, 
            header: 'You have completed the study'
        }], 
        
        //Use if you want to redirect the participants elsewhere at the end of the study
        redirect:
        [{ 
			//Replace with any URL you need to put at the end of your study, or just remove this task from the sequence below
            type:'redirect', name:'redirecting', url: 'https://www.google.com/search' 
        }],
		
		//This task waits until the data are sent to the server.
        uploading: uploading_task({header: 'just a moment', body:'Please wait, sending data... '})
    });

    API.addSequence([
        { type: 'isTouch' }, //Use Minno's internal touch detection mechanism. 
        
        { type: 'post', path: ['$isTouch', 'raceSet', 'blackLabels', 'whiteLabels'] },

        // apply touch only styles
        {
            mixer:'branch',
            conditions: {compare:'global.$isTouch', to: true},
            data: [
                {
                    type: 'injectStyle',
                    css: [
                        '* {color:red}',
                        '[piq-page] {background-color: #fff; border: 1px solid transparent; border-radius: 4px; box-shadow: 0 1px 1px rgba(0, 0, 0, 0.05); margin-bottom: 20px; border-color: #bce8f1;}',
                        '[piq-page] > ol {margin: 15px;}',
                        '[piq-page] > .btn-group {margin: 0px 15px 15px 15px;}',
                        '.container {padding:5px;}',
                        '[pi-quest]::before, [pi-quest]::after {content: " ";display: table;}',
                        '[pi-quest]::after {clear: both;}',
                        '[pi-quest] h3 { border-bottom: 1px solid transparent; border-top-left-radius: 3px; border-top-right-radius: 3px; padding: 10px 15px; color: inherit; font-size: 2em; margin-bottom: 20px; margin-top: 0;background-color: #d9edf7;border-color: #bce8f1;color: #31708f;}',
                        '[pi-quest] .form-group > label {font-size:1.2em; font-weight:normal;}',

                        '[pi-quest] .btn-toolbar {margin:15px;float:none !important; text-align:center;position:relative;}',
                        '[pi-quest] [ng-click="decline($event)"] {position:absolute;right:0;bottom:0}',
                        '[pi-quest] [ng-click="submit()"] {width:30%;line-height: 1.3333333;border-radius: 6px;}',
                        // larger screens
                        '@media (min-width: 480px) {',
                        ' [pi-quest] [ng-click="submit()"] {width:30%;padding: 10px 16px;font-size: 1.6em;}',
                        '}',
                        // phones and smaller screens
                        '@media (max-width: 480px) {',
                        ' [pi-quest] [ng-click="submit()"] {padding: 8px 13px;font-size: 1.2em;}',
                        ' [pi-quest] [ng-click="decline($event)"] {font-size: 0.9em;padding:3px 6px;}',
                        '}'
                    ]
                }
            ]
        },
        
        
        {inherit: 'intro'},
        {
            mixer:'random',
            data:[
                {inherit: 'explicits'},

                // force the instructions to preceed the iat
                {
                    mixer: 'wrapper',
                    data: [
                        {inherit: 'raceiat_instructions'},
                        {inherit: 'raceiat'}
                    ]
                }
            ]
        },

		{inherit: 'uploading'},
        {inherit: 'lastpage'},
        {inherit: 'redirect'}
    ]);

    return API.script;
});
