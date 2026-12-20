# ManeuverMargin
ManeuverMargin

Physics-Based Two-Wheeler Road Safety Simulation & Decision Support Platform

ManeuverMargin is an interactive road-safety simulation platform designed to analyse critical road situations involving two-wheelers and pedestrians. It explores how factors such as vehicle speed, rider reaction time, road friction, pedestrian movement, visibility and available lateral space influence the feasibility of emergency manoeuvres.

The platform combines physics-based simulation, interactive 3D road environments, scenario analysis and intervention testing to help users understand road-safety risks and evaluate potential infrastructure improvements before implementation.

---

1. Theme and Problem

Theme: Road Safety

Road accidents involving two-wheelers and pedestrians can occur when riders encounter unexpected obstacles, sudden pedestrian movements, restricted visibility or insufficient road space.

Conventional road-safety assessments often focus on general traffic conditions and accident statistics, while the physical feasibility of a rider's emergency response under changing road conditions can be difficult to visualise and compare.

ManeuverMargin addresses this problem by providing a simulation-based environment to study these critical situations, analyse available manoeuvring margins and explore possible road-safety interventions.

2. Solution Overview

ManeuverMargin provides an interactive platform where users can recreate road-risk scenarios, modify environmental and vehicle parameters, simulate emergency responses and compare possible safety interventions.

Its primary capabilities include:

- 3D Road Simulation: Interactive three-dimensional road environments representing different traffic and pedestrian situations.
- Multiple Manoeuvre Analysis: Comparison of braking, steering and combined braking-steering responses.
- Scenario-Based Assessment: Predefined road-safety scenarios involving visibility obstruction, sudden pedestrian intrusion, limited escape space and wet road surfaces.
- Physics-Based Calculations: Analysis of stopping distance, reaction distance, braking feasibility, lateral movement and minimum clearance.
- Monte Carlo Analysis: Repeated simulations with variations in important parameters to examine the range of possible outcomes.
- Intervention Laboratory: Testing potential improvements such as obstruction removal, speed reduction, crossing relocation, refuge islands, traffic calming and improved lighting.
- Workspace and Reporting: Organising projects, saving simulation runs, reviewing historical results and generating reports.

3. How It Works

ManeuverMargin follows a scenario-driven simulation workflow.

Step 1: Select a Road Scenario

Choose a predefined scenario or configure the available simulation parameters.

Step 2: Configure Road Conditions

Adjust relevant variables, including:

- Rider speed (km/h)
- Pedestrian speed (m/s)
- Rider reaction time (seconds)
- Road-tyre friction coefficient
- Effective visibility distance (metres)
- Available lateral space (metres)
- Pedestrian movement behaviour
- Presence of parked vehicles and road infrastructure

Step 3: Run the Simulation

The physics engine calculates the rider's response under three manoeuvre modes:

1. Emergency braking
2. Emergency steering
3. Combined braking and steering

Step 4: Analyse Results

The platform evaluates:

- Required stopping distance
- Reaction and braking distances
- Time-to-collision baseline
- Minimum clearance
- Braking and steering threat indicators
- Manoeuvre feasibility
- Sightline obstruction
- Available manoeuvre margin

Step 5: Perform Monte Carlo Analysis

The simulation performs 320 trials with variations in parameters such as friction, reaction time, pedestrian speed and rider speed. This helps explore how changing conditions affect the calculated outcomes.

Step 6: Test Safety Interventions

Users can apply proposed interventions and compare the resulting simulation outcomes against the original scenario.

Step 7: Review and Export

Simulation results can be organised through workspaces, reviewed through run history and used to generate reports.

4. Setup and Run

Prerequisites

- Node.js 20 or later
- npm
- Git
- A modern browser with WebGL support for the 3D experience

Installation

Clone the repository:

git clone YOUR_GITHUB_REPOSITORY_URL

Navigate to the project directory:

cd ManeuverMargin

Install dependencies:

npm install

Environment Configuration

Create a local environment file:

cp .env.example .env

Configure the required values according to the services you intend to use.

For the Render-hosted physics API, configure:

VITE_PHYSICS_API_URL=https://YOUR-RENDER-SERVICE.onrender.com

Keep private API keys and credentials out of the repository.

Run Locally

Start the development server:

npm run dev

Open the local URL displayed in your terminal.

Build for Production

npm run build

Generate Standalone Build

npm run build:standalone

Type Checking

npm run lint

Note: The application also includes a browser-local Demo Workspace that can be explored without requiring a user login. Demo data is stored locally and is not automatically synchronised with Firebase.

5. Data and Components

Technology Stack

Component| Technology
Frontend| React 19
Build Tool| Vite
Programming Language| TypeScript
Styling| Tailwind CSS
3D Visualisation| Three.js
Animations| Framer Motion, GSAP
Data Visualisation| Recharts
Authentication| Firebase Authentication
Cloud Database| Cloud Firestore
Report Generation| jsPDF
Backend API| Node.js, Express
Physics Engine| Custom TypeScript simulation engine

Core Project Structure

ManeuverMargin/
│
├── src/
│   ├── components/
│   ├── context/
│   ├── data/
│   │   └── scenarios.ts
│   ├── firebase/
│   ├── services/
│   ├── simulation/
│   │   ├── engine.ts
│   │   └── types.ts
│   ├── three/
│   ├── utils/
│   └── workspace/
│       ├── pages/
│       └── three3d/
│
├── server/
│   └── index.ts
│
├── functions/
│   └── src/
│       └── index.ts
│
├── public/
├── docs/
├── scripts/
├── package.json
├── .env.example
└── README.md

Data Sources

The current prototype uses:

- Predefined scenario configurations maintained in "src/data/scenarios.ts".
- User-configurable simulation parameters.
- Physics calculations performed by the custom simulation engine.
- Generated Monte Carlo samples for uncertainty exploration.
- Demo workspace records and user-created simulation data.
- Firebase Firestore for cloud-backed workspace data when configured.

Data transparency: The current prototype primarily uses predefined and computationally generated simulation inputs. It does not claim to use a validated real-world accident dataset or independently verified field measurements.

6. Results and Testing

ManeuverMargin provides calculated simulation outputs that allow users to compare different emergency responses and road conditions.

Key Evaluation Parameters

Parameter| Purpose
Stopping Distance| Estimates the distance required to stop
Reaction Distance| Measures distance travelled during rider reaction time
Braking Distance| Estimates distance covered during braking
Minimum Clearance| Evaluates the closest separation between road users
Brake Threat Number (BTN)| Indicates braking demand relative to available friction
Steer Threat Number (STN)| Indicates steering demand relative to available lateral grip
Manoeuvre Margin| Indicates available stopping margin
Monte Carlo Feasibility Rate| Summarises feasible outcomes across simulation trials
Sightline Analysis| Evaluates visibility obstruction and its associated delay

Scenarios Included

The prototype includes predefined scenarios such as:

1. Blind Crossing
2. Sudden Intrusion
3. Limited Escape Space
4. Wet Surface
5. Unpredictable Pedestrian

Testing Conditions

The simulation engine supports variations in:

- Vehicle speed
- Pedestrian movement behaviour
- Rider reaction time
- Road friction
- Visibility
- Lateral clearance
- Parked vehicle obstruction
- Crossing position
- Refuge island availability
- Traffic calming
- Improved lighting

Current Limitations

- Simulation outputs depend on the assumptions and parameter ranges implemented in the physics model.
- Monte Carlo results represent computationally generated variations, not observed accident probabilities.
- The current model has not been independently validated against controlled physical experiments or real-world accident datasets.
- Results should be treated as research and decision-support estimates, not certified crash predictions or guarantees of road safety.

7. Demo and Pitch Links

Project Demo: [https://maneuvermargin.ai.studio]

GitHub Repository: [https://github.com/gaurikadhamija/maneuvermargin]

Demo Video: [https://drive.google.com/drive/folders/1q3jTs8EcG8rs7czEOQn_1XIGYCIk73nk]

Pitch Deck: [https://canva.link/afyw292ansof51a]

The demonstration showcases the interactive road environments, scenario selection, simulation engine, manoeuvre comparisons, Monte Carlo analysis and intervention-testing workflow.

8. Team

Project: ManeuverMargin

Team Name: [Techsters]

Team Member| Contribution
[Chhavi jain]| [Team lead,backend and research]
[Chandni kumari]| [3D simulation]
[Gaurika dhamija]| [frontend]

---

Future Scope

Potential future development directions include:

- Integration of real-world road geometry and traffic datasets.
- Calibration and validation using controlled experiments and field observations.
- More detailed vehicle dynamics and pedestrian behaviour models.
- Integration with road infrastructure assessment systems.
- Advanced risk analysis and predictive decision-support capabilities.
- Expansion to additional vehicle categories and road-user scenarios.

Disclaimer

ManeuverMargin is a research-oriented road-safety simulation and decision-support prototype. Its outputs are model-based estimates intended for exploration and comparative analysis. They should not be interpreted as certified vehicle-dynamics predictions, collision guarantees or substitutes for professional road-safety engineering assessments.

---

ManeuverMargin — Understanding the margin between a road hazard and a safe manoeuvre.


